"""Cabeça de argila no Blender: rosto canônico do MediaPipe + casca de crânio e pescoço.

A casca sai da borda do rosto (o contorno de 36 vértices do mesh canônico) e é
"varrida" para trás até um polo na nuca. Cada vértice da borda gera um caminho
em coordenadas esféricas em volta de um centro C dentro da cabeça; o raio de cada
ponto do caminho vem de uma forma implícita (crânio + mandíbula + pescoço, unidos
com união suave). Perto do rosto o raio é misturado com o da borda, então a casca
nasce exatamente nos vértices da borda: rosto e casca são uma malha só, sem fresta.
Depois a subdivisão Catmull-Clark (nível 2) é aplicada e alisa a junção.
"""
import math

import bmesh
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

from hof3d import geometry

NOME_OBJETO = "Cabeca"
NOME_MATERIAL = "Argila"
COR_ARGILA = (0.62, 0.62, 0.62, 1.0)

# Centro de onde a casca é projetada (cm, eixos da cena).
CENTRO = Vector((0.0, 3.0, -2.0))
# Quantidade de anéis entre a borda do rosto e o polo da nuca.
ANEIS = 48
# Abertura (radianos) da faixa em que o raio da borda se mistura com o da forma.
MISTURA = math.radians(28.0)
# Abertura da faixa em que a casca ainda segue a tangente do rosto na borda
# (evita vinco entre rosto e casca).
TANGENTE = math.radians(8.0)


def _sd_elipsoide(p, centro, raios):
    """Distância aproximada até um elipsoide (exata na superfície)."""
    q = Vector(((p.x - centro[0]) / raios[0], (p.y - centro[1]) / raios[1], (p.z - centro[2]) / raios[2]))
    return (q.length - 1.0) * min(raios)


def _sd_capsula_vertical(p, x, y, z_cima, z_baixo, rx, ry):
    """Cápsula vertical de seção elíptica (rx, ry), do z_cima ao z_baixo."""
    z = min(max(p.z, z_baixo), z_cima)
    escala = min(rx, ry)
    q = Vector(((p.x - x) / rx * escala, (p.y - y) / ry * escala, p.z - z))
    return q.length - escala


def _uniao_suave(a, b, k):
    h = max(k - abs(a - b), 0.0) / k
    return min(a, b) - h * h * k * 0.25


def _forma(p):
    """Função implícita da casca: negativa dentro, positiva fora."""
    cranio = _sd_elipsoide(p, (0.0, 3.0, 2.2), (7.9, 9.6, 10.4))
    mandibula = _sd_elipsoide(p, (0.0, 2.2, -6.6), (6.2, 5.0, 3.4))
    pescoco = _sd_capsula_vertical(p, 0.0, 4.6, -6.0, -13.0, 5.0, 5.0)
    d = _uniao_suave(cranio, mandibula, 3.0)
    return _uniao_suave(d, pescoco, 1.5)


def _raio(direcao):
    """Distância de CENTRO até a superfície da forma, na direção dada."""
    passo = 0.25
    t = 0.0
    while t < 60.0:
        if _forma(CENTRO + direcao * (t + passo)) > 0.0:
            a, b = t, t + passo
            for _ in range(30):
                m = 0.5 * (a + b)
                if _forma(CENTRO + direcao * m) > 0.0:
                    b = m
                else:
                    a = m
            return 0.5 * (a + b)
        t += passo
    return t


def _direcao(theta, phi):
    """phi é o ângulo a partir de -Y (frente); theta gira no plano X-Z."""
    s = math.sin(phi)
    return Vector((s * math.cos(theta), -math.cos(phi), s * math.sin(theta)))


def _suave(x):
    """Smoothstep de 0 a 1."""
    x = min(1.0, max(0.0, x))
    return x * x * (3.0 - 2.0 * x)


def _borda(faces):
    """Contorno do rosto: vértices das arestas que só têm uma face, em ordem."""
    contagem = {}
    for f in faces:
        for i in range(len(f)):
            a, b = f[i], f[(i + 1) % len(f)]
            chave = (min(a, b), max(a, b))
            contagem[chave] = contagem.get(chave, 0) + 1
    vizinhos = {}
    for (a, b), n in contagem.items():
        if n == 1:
            vizinhos.setdefault(a, []).append(b)
            vizinhos.setdefault(b, []).append(a)
    inicio = min(vizinhos)
    laco = [inicio]
    anterior = None
    atual = inicio
    while True:
        proximo = [v for v in vizinhos[atual] if v != anterior][0]
        if proximo == inicio:
            break
        laco.append(proximo)
        anterior, atual = atual, proximo
    return laco


def _malha_base():
    """Vértices e faces antes da subdivisão: 468 do rosto (na ordem do OBJ) + casca."""
    verts_obj, faces = geometry.read_obj(geometry.OBJ_PADRAO)
    verts = [Vector(geometry.to_blender(v)) for v in verts_obj]
    faces = [tuple(f) for f in faces]
    borda = _borda(faces)

    # Tangente de saída do rosto em cada vértice da borda: da média dos vizinhos
    # internos para o vértice da borda.
    na_borda = set(borda)
    vizinhos = {i: set() for i in borda}
    for f in faces:
        for a in f:
            if a in na_borda:
                vizinhos[a].update(b for b in f if b not in na_borda)
    tangentes = []
    for i in borda:
        media = sum((verts[j] for j in vizinhos[i]), Vector()) / max(1, len(vizinhos[i]))
        tangentes.append((verts[i] - media).normalized())

    aneis = [borda]
    caminhos = []
    for i in borda:
        rel = verts[i] - CENTRO
        r0 = rel.length
        d = rel / r0
        phi0 = math.acos(max(-1.0, min(1.0, -d.y)))
        theta = math.atan2(d.z, d.x)
        caminhos.append((theta, phi0, r0, _raio(d)))

    for k in range(1, ANEIS):
        t = k / ANEIS
        anel = []
        for (theta, phi0, r0, raio0), i, tangente in zip(caminhos, borda, tangentes):
            phi = phi0 + (math.pi - phi0) * t
            direcao = _direcao(theta, phi)
            # Raio da forma com a diferença da borda, que some ao longo da faixa MISTURA.
            r = _raio(direcao) + (r0 - raio0) * (1.0 - _suave((phi - phi0) / MISTURA))
            radial = CENTRO + direcao * r
            seguindo = verts[i] + tangente * (r0 * (phi - phi0))
            w = _suave((phi - phi0) / TANGENTE)
            anel.append(len(verts))
            verts.append(seguindo.lerp(radial, w))
        aneis.append(anel)

    polo = len(verts)
    verts.append(CENTRO + _direcao(0.0, math.pi) * _raio(_direcao(0.0, math.pi)))

    n = len(borda)
    for a, b in zip(aneis, aneis[1:]):
        for j in range(n):
            faces.append((a[j], a[(j + 1) % n], b[(j + 1) % n], b[j]))
    ultimo = aneis[-1]
    for j in range(n):
        faces.append((ultimo[j], ultimo[(j + 1) % n], polo))
    return verts, faces, verts[:468]


def _material():
    mat = bpy.data.materials.get(NOME_MATERIAL) or bpy.data.materials.new(NOME_MATERIAL)
    mat.diffuse_color = COR_ARGILA
    return mat


def build_head(collection_name="HOF"):
    """Cria (ou recria) o objeto `Cabeca` na coleção dada e devolve o objeto."""
    antigo = bpy.data.objects.get(NOME_OBJETO)
    if antigo is not None:
        malha_antiga = antigo.data
        bpy.data.objects.remove(antigo, do_unlink=True)
        if malha_antiga.users == 0:
            bpy.data.meshes.remove(malha_antiga)

    colecao = bpy.data.collections.get(collection_name)
    if colecao is None:
        colecao = bpy.data.collections.new(collection_name)
    cena = bpy.context.scene
    if colecao.name not in cena.collection.children:
        cena.collection.children.link(colecao)

    verts, faces, rosto = _malha_base()
    base = bpy.data.meshes.new(NOME_OBJETO + "_base")
    base.from_pydata([tuple(v) for v in verts], [], faces)
    # Normais para fora em toda a malha (rosto e casca com a mesma orientação).
    bm = bmesh.new()
    bm.from_mesh(base)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(base)
    bm.free()

    obj = bpy.data.objects.new(NOME_OBJETO, base)
    colecao.objects.link(obj)

    # Subdivisão aplicada na malha: avalia o modificador e troca os dados do objeto.
    mod = obj.modifiers.new("Subdivisao", "SUBSURF")
    mod.levels = 2
    mod.render_levels = 2
    depsgraph = bpy.context.evaluated_depsgraph_get()
    final = bpy.data.meshes.new_from_object(obj.evaluated_get(depsgraph))
    obj.modifiers.remove(mod)
    obj.data = final
    final.name = NOME_OBJETO
    bpy.data.meshes.remove(base)

    final.shade_smooth()
    final.materials.append(_material())
    obj["landmarks"] = [c for v in rosto for c in v]
    return obj


def landmark(obj, i):
    """Posição original (antes da subdivisão) do vértice canônico i."""
    lm = obj["landmarks"]
    return Vector((lm[3 * i], lm[3 * i + 1], lm[3 * i + 2]))


def _bvh(obj):
    malha = obj.data
    mundo = obj.matrix_world
    return BVHTree.FromPolygons([mundo @ v.co for v in malha.vertices], [tuple(p.vertices) for p in malha.polygons])


def bake_points(obj, points2d=None, image_map=None):
    """Leva os pontos do template 2D para a superfície da cabeça.

    Cada ponto vira um raio que sai de Y = -50 na direção +Y, no (X, Z) dado pelo
    mapa da imagem canônica. Se o raio errar a cabeça, usa o ponto mais próximo
    da superfície. Devolve a lista no formato de `templates/canonical-3d.json`.
    """
    pontos = points2d if points2d is not None else geometry.load_points2d()
    mapa = image_map or geometry.canonical_image_map()
    bvh = _bvh(obj)
    saida = []
    for p in pontos:
        X, Z = mapa.to_scene(p["x"], p["y"])
        pos, normal, _, _ = bvh.ray_cast(Vector((X, -50.0, Z)), Vector((0.0, 1.0, 0.0)))
        if pos is None:
            pos, normal, _, _ = bvh.find_nearest(Vector((X, 0.0, Z)))
        normal = normal.normalized()
        saida.append({
            "region": p["region"],
            "side": p["side"],
            "point_key": p["point_key"],
            "position": [round(c, 5) for c in pos],
            "normal": [round(c, 5) for c in normal],
        })
    return saida
