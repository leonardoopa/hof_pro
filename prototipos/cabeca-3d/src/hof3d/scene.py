"""Cena do Blender: cabeça com o plano aplicado, marcadores, câmeras e luz (bpy).

Tudo o que é criado aqui fica na coleção `HOF` (a cabeça e as câmeras) e na filha
dela `HOF_Marcadores`. O reset apaga só essas coleções, os objetos delas e os dados
que ficarem sem uso; nada do usuário é tocado.
"""
from __future__ import annotations

import hashlib
import json
import math
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Vector
from mathutils.kdtree import KDTree

from hof3d import catalog as catalogo
from hof3d import geometry, head, plan, reference, shapes

COLECAO = "HOF"
COLECAO_MARCADORES = "HOF_Marcadores"

RAIO_MARCADOR = 0.22
AFASTAMENTO_NORMAL = 0.15
# Distância entre marcadores de pontos repetidos no mesmo lugar.
AFASTAMENTO_REPETIDO = 0.3
COR_DESCONHECIDO = "#8b8696"

# Vistas: nome -> ângulo (graus) que a câmera gira em volta de Z, a partir da frente
# (-Y), para o lado D do paciente (-X).
VISTAS = {"frente": 0.0, "34d": 45.0, "perfil_d": 90.0}
CAMERAS = {nome: "Cam_" + nome for nome in VISTAS}
DISTANCIA_CAMERA = 60.0
# Corte de baixo: cerca de 2 cm abaixo do ponto platisma "banda", escondendo o
# arremate arredondado do pescoço.
CORTE_ABAIXO_BANDA = 2.0
MARGEM = 1.08

COR_FUNDO = (0.86, 0.86, 0.87)
LUZ_STUDIO = "basic.sl"
# basic.sl sem rotação: luz simétrica (D e E comparáveis) e sem a emenda do crânio
# que studio.sl e Default mostram.
ROTACAO_LUZ = 0.0

RAIZ = Path(__file__).resolve().parents[2]


# --- reset -----------------------------------------------------------------

def _colecoes_hof():
    raiz = bpy.data.collections.get(COLECAO)
    if raiz is None:
        return []
    saida, pilha = [], [raiz]
    while pilha:
        c = pilha.pop()
        saida.append(c)
        pilha.extend(c.children)
    extra = bpy.data.collections.get(COLECAO_MARCADORES)
    if extra is not None and extra not in saida:
        saida.append(extra)
    return saida


def clear_scene():
    """Apaga as coleções do HOF, os objetos delas e os dados que ficarem órfãos."""
    colecoes = _colecoes_hof()
    dados, materiais = set(), set()
    for c in colecoes:
        for obj in list(c.objects):
            if obj.data is not None:
                dados.add(obj.data)
                for slot in getattr(obj.data, "materials", []) or []:
                    if slot is not None:
                        materiais.add(slot)
            bpy.data.objects.remove(obj, do_unlink=True)
    for c in colecoes:
        bpy.data.collections.remove(c)
    for d in dados:
        if d.users == 0:
            if isinstance(d, bpy.types.Mesh):
                bpy.data.meshes.remove(d)
            elif isinstance(d, bpy.types.Camera):
                bpy.data.cameras.remove(d)
    for m in materiais:
        if m.users == 0:
            bpy.data.materials.remove(m)


def _colecao(nome, pai):
    c = bpy.data.collections.get(nome) or bpy.data.collections.new(nome)
    if c.name not in pai.children:
        pai.children.link(c)
    return c


# --- marcadores ------------------------------------------------------------

def _rgba(hexa):
    h = hexa.lstrip("#")
    srgb = [int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4)]
    # diffuse_color é linear; converte do sRGB do catálogo.
    lin = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in srgb]
    return (lin[0], lin[1], lin[2], 1.0)


def point_color(p, catalog):
    info = catalog.treatment(p.treatment)
    return info["color"] if (info and p.unit) else COR_DESCONHECIDO


def _material_marcador(hexa):
    nome = "HOF_Marcador_" + hexa.lstrip("#").lower()
    mat = bpy.data.materials.get(nome) or bpy.data.materials.new(nome)
    mat.diffuse_color = _rgba(hexa)
    return mat


def _malha_marcador(hexa):
    nome = "HOF_Marcador_" + hexa.lstrip("#").lower()
    malha = bpy.data.meshes.get(nome)
    if malha is None:
        malha = bpy.data.meshes.new(nome)
        bm = bmesh.new()
        bmesh.ops.create_uvsphere(bm, u_segments=20, v_segments=12, radius=RAIO_MARCADOR)
        bm.to_mesh(malha)
        bm.free()
        malha.shade_smooth()
        malha.materials.append(_material_marcador(hexa))
    return malha


def point_id(p):
    return "%s.%s.%s.%d" % (p.region, p.side, p.point_key, p.index)


def _grupo(p, points3d):
    """Chave de agrupamento dos marcadores: pontos repetidos no mesmo lugar ficam lado a lado.

    Ponto com nome agrupa pela chave do template. Ponto livre tem chave própria
    (`plan.key3d`), então agrupa pela região, lado e posição 3D arredondada.
    """
    chave = plan.key3d(p)
    if not p.free:
        return chave
    info = points3d.get(chave)
    if info is None:
        return chave
    return (p.region, p.side, "#livre", tuple(round(c, 3) for c in info["position"]))


def marker_positions(points, points3d):
    """Posição de cada marcador (None se o ponto não estiver nos pontos 3D)."""
    grupos = {}
    for i, p in enumerate(points):
        grupos.setdefault(_grupo(p, points3d), []).append(i)
    posicoes = [None] * len(points)
    for indices in grupos.values():
        info = points3d.get(plan.key3d(points[indices[0]]))
        if info is None:
            continue
        pos = Vector(info["position"])
        normal = Vector(info["normal"]).normalized()
        tangente = Vector((0.0, 0.0, 1.0)).cross(normal)
        tangente = tangente.normalized() if tangente.length > 1e-6 else Vector((1.0, 0.0, 0.0))
        base = pos + normal * AFASTAMENTO_NORMAL
        n = len(indices)
        for k, i in enumerate(indices):
            posicoes[i] = base + tangente * (AFASTAMENTO_REPETIDO * (k - (n - 1) / 2.0))
    return posicoes


def add_markers(points, points3d, catalog):
    """Uma esfera por ponto do plano, na coleção `HOF_Marcadores`. Devolve os objetos."""
    hof = bpy.data.collections.get(COLECAO) or _colecao(COLECAO, bpy.context.scene.collection)
    colecao = _colecao(COLECAO_MARCADORES, hof)
    for obj in list(colecao.objects):
        bpy.data.objects.remove(obj, do_unlink=True)
    cabeca = bpy.data.objects.get(head.NOME_OBJETO)
    arvore = None
    if cabeca is not None:
        verts = cabeca.data.vertices
        arvore = KDTree(len(verts))
        for v in verts:
            arvore.insert(v.co, v.index)
        arvore.balance()

    objetos = []
    for p, pos in zip(points, marker_positions(points, points3d)):
        if pos is None:
            continue
        cor = point_color(p, catalog)
        obj = bpy.data.objects.new("Marcador_" + point_id(p), _malha_marcador(cor))
        obj.location = pos
        obj["hof_id"] = point_id(p)
        obj["hof_base"] = list(pos)
        if arvore is not None:
            obj["hof_vertice"] = arvore.find(pos)[1]
        colecao.objects.link(obj)
        objetos.append(obj)
    return objetos


def markers():
    colecao = bpy.data.collections.get(COLECAO_MARCADORES)
    return list(colecao.objects) if colecao else []


def show_markers(visivel: bool):
    colecao = bpy.data.collections.get(COLECAO_MARCADORES)
    if colecao is not None:
        colecao.hide_render = not visivel
        colecao.hide_viewport = False


# --- fases -----------------------------------------------------------------

def set_phase(obj, phase: str, expression: str | None = None, weight: float = 1.0):
    """Põe a cabeça na fase (`antes`/`depois`) com a expressão no peso dado.

    Os marcadores acompanham o volume: na fase `depois`, somam o deslocamento da
    chave `volume` no vértice mais próximo.
    """
    if phase not in ("antes", "depois"):
        raise ValueError("fase inválida: %r" % phase)
    blocos = obj.data.shape_keys.key_blocks
    for b in blocos:
        if b.name != "Basis":
            b.value = 0.0
    blocos["volume"].value = 1.0 if phase == "depois" else 0.0
    if expression:
        blocos[expression + ("_depois" if phase == "depois" else "")].value = weight

    volume = shapes.vertex_displacement(obj, "volume") if phase == "depois" else None
    for m in markers():
        base = Vector(m["hof_base"])
        if volume is not None and "hof_vertice" in m:
            base = base + Vector(volume[m["hof_vertice"]])
        m.location = base
    bpy.context.view_layer.update()


# --- câmeras e luz ---------------------------------------------------------

def _direcao_vista(graus):
    """Direção da cabeça para a câmera."""
    a = math.radians(graus)
    return Vector((-math.sin(a), -math.cos(a), 0.0))


def _base_camera(direcao):
    """Eixos (direita, cima) da imagem para a câmera que olha na direção -direcao."""
    frente = -direcao
    cima = Vector((0.0, 0.0, 1.0))
    direita = frente.cross(cima).normalized()
    return direita, cima


def add_cameras(obj, points3d, aspecto=768 / 1024):
    """Câmeras ortográficas das três vistas, com a mesma escala, cortando o pescoço."""
    hof = bpy.data.collections.get(COLECAO) or _colecao(COLECAO, bpy.context.scene.collection)
    banda = points3d.get(("platisma", "D", "banda"))
    corte = (banda["position"][2] if banda else -10.6) - CORTE_ABAIXO_BANDA
    co = np.array([v.co for v in obj.data.vertices])
    co = co[co[:, 2] >= corte]
    topo = co[:, 2].max()
    altura = topo - corte

    centros, escala = {}, altura * MARGEM
    for nome, graus in VISTAS.items():
        direita, _ = _base_camera(_direcao_vista(graus))
        u = co @ np.asarray(direita)
        centros[nome] = 0.5 * (u.min() + u.max())
        escala = max(escala, (u.max() - u.min()) * MARGEM / aspecto)
    # Base do quadro no corte; a sobra de altura vai para cima.
    centro_z = corte + escala / 2.0

    cameras = {}
    for nome, graus in VISTAS.items():
        direcao = _direcao_vista(graus)
        direita, _ = _base_camera(direcao)
        nome_cam = CAMERAS[nome]
        antiga = bpy.data.objects.get(nome_cam)
        if antiga is not None:
            dados = antiga.data
            bpy.data.objects.remove(antiga, do_unlink=True)
            if dados.users == 0:
                bpy.data.cameras.remove(dados)
        dados = bpy.data.cameras.new(nome_cam)
        dados.type = "ORTHO"
        dados.ortho_scale = escala
        dados.clip_start = 1.0
        dados.clip_end = DISTANCIA_CAMERA * 2
        cam = bpy.data.objects.new(nome_cam, dados)
        alvo = direita * centros[nome] + Vector((0.0, 0.0, centro_z))
        cam.location = alvo + direcao * DISTANCIA_CAMERA
        cam.rotation_mode = "QUATERNION"
        cam.rotation_quaternion = (-direcao).to_track_quat("-Z", "Y")
        hof.objects.link(cam)
        cameras[nome] = cam
    bpy.context.scene.camera = cameras["frente"]
    return cameras


def setup_render():
    """Workbench com luz STUDIO, cor do material, sem cavidade e fundo cinza-claro liso."""
    cena = bpy.context.scene
    cena.render.engine = "BLENDER_WORKBENCH"
    sombra = cena.display.shading
    sombra.light = "STUDIO"
    sombra.studio_light = LUZ_STUDIO
    sombra.studiolight_rotate_z = ROTACAO_LUZ
    sombra.color_type = "MATERIAL"
    # Cavidade desligada: ela transforma a triangulação das áreas deslocadas em sulcos.
    sombra.show_cavity = False
    sombra.show_object_outline = False
    sombra.show_specular_highlight = False
    sombra.show_shadows = False
    if cena.world is None:
        cena.world = bpy.data.worlds.new("HOF_Mundo")
    cena.world.color = COR_FUNDO
    cena.render.film_transparent = False
    cena.view_settings.view_transform = "Standard"
    cena.view_settings.look = "None"


# --- montagem --------------------------------------------------------------

def load_points(plan_path):
    """Lê o plano e casa com o template. Devolve (plano, pontos, avisos, catálogo)."""
    cat = catalogo.load_catalog()
    plano = plan.load_plan(Path(plan_path))
    pontos, avisos = plan.match_points(plano, geometry.load_points2d(), cat)
    return plano, pontos, avisos, cat


def locate_free_points(obj, points, warnings=None) -> dict:
    """Posição 3D dos pontos livres: {plan.key3d(p): {"position", "normal"}}.

    Cada ponto livre vai da foto de referência para o template canônico 2D
    (`reference.to_canonical`) e dali para a superfície da cabeça com o mesmo raio
    dos pontos do template (`head.bake_points` com `geometry.canonical_image_map()`).
    Ponto com coordenada não finita é ignorado; se `warnings` for uma lista, recebe
    o aviso `coordenada_invalida`.
    """
    livres = [p for p in points if p.free]
    if not livres:
        return {}
    pares = reference.load_pairs()
    triangulos = reference.delaunay(pares.src)
    chaves, pontos2d = [], []
    for p in livres:
        try:
            cx, cy = reference.to_canonical(p.x, p.y, pares, triangulos)
        except ValueError:
            if warnings is not None:
                warnings.append({
                    "code": "coordenada_invalida",
                    "message": "Ponto livre de %s com coordenada inválida; ele foi ignorado." % p.region,
                    "region": p.region,
                    "point_key": "",
                })
            continue
        chaves.append(plan.key3d(p))
        pontos2d.append({"region": p.region, "side": p.side, "point_key": p.point_key, "x": cx, "y": cy})
    if not pontos2d:
        return {}
    assados = head.bake_points(obj, pontos2d, geometry.canonical_image_map())
    return {k: {"position": a["position"], "normal": a["normal"]} for k, a in zip(chaves, assados)}


def plan_points3d(obj, points, warnings=None):
    """Pontos 3D do plano: template mais os livres posicionados na cabeça.

    Devolve (pontos com posição, dicionário por `plan.key3d`). O ponto livre que não
    pôde ser posicionado sai da lista (com aviso em `warnings`).
    """
    p3d = dict(geometry.load_points3d())
    p3d.update(locate_free_points(obj, points, warnings))
    return [p for p in points if plan.key3d(p) in p3d], p3d


def plan_digest(plan_path) -> str:
    """sha256 dos bytes do arquivo do plano: muda quando o plano é editado no mesmo caminho."""
    return hashlib.sha256(Path(plan_path).read_bytes()).hexdigest()


def build_scene(plan_path, reset: bool = True) -> dict:
    """Monta a cena do plano: cabeça, shape keys, marcadores, câmeras e luz."""
    if reset:
        clear_scene()
    _, pontos, avisos, cat = load_points(plan_path)
    obj = head.build_head(COLECAO)
    pontos, p3d = plan_points3d(obj, pontos, avisos)
    resumo = shapes.apply_plan(obj, pontos, p3d, cat)
    add_markers(pontos, p3d, cat)
    add_cameras(obj, p3d)
    setup_render()
    set_phase(obj, "antes")
    show_markers(True)
    bpy.context.scene["hof_plano"] = str(Path(plan_path).resolve())
    bpy.context.scene["hof_plano_sha256"] = plan_digest(plan_path)
    return {"points": len(pontos), "warnings": avisos, "summary": resumo}
