"""Render das imagens e vídeos da cena e gravação do `manifest.json` (bpy).

Formato do manifest: ver `global-context` do plano (contrato com `viewer/app.js`).
"""
from __future__ import annotations

import json
import time
from datetime import datetime, timezone
from pathlib import Path

import bpy
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector
from mathutils.bvhtree import BVHTree

import hof3d
from hof3d import head, plan, scene

AVISO = "Ilustração gerada a partir do plano. Não é previsão de resultado."
FASES = ("antes", "depois")
EXPRESSOES = ("franzir", "surpresa", "sorriso")
IMAGEM = (768, 1024)
VIDEO = (720, 960)
FPS = 24
# Vídeo: 12 neutros e, por expressão, 18 subindo, 12 no pico, 18 descendo e 6 neutros.
NEUTRO_INICIAL, SUBIDA, PICO, DESCIDA, NEUTRO = 12, 18, 12, 18, 6
# Tolerância (cm) do raio de visibilidade: acerto mais perto que isto do ponto não conta.
TOLERANCIA = 0.05
# AA do Workbench nos vídeos (mais baixo que nas imagens, por tempo de render).
AA_VIDEO = "5"
AA_OPCOES = (5, 8, 11, 16, 32)


def video_weights():
    """Lista de (expressão ou None, peso) por quadro do vídeo (174 quadros)."""
    quadros = [(None, 0.0)] * NEUTRO_INICIAL
    for e in EXPRESSOES:
        quadros += [(e, _suave((i + 1) / SUBIDA)) for i in range(SUBIDA)]
        quadros += [(e, 1.0)] * PICO
        quadros += [(e, _suave(1.0 - (i + 1) / DESCIDA)) for i in range(DESCIDA)]
        quadros += [(None, 0.0)] * NEUTRO
    return quadros


def _suave(x):
    return x * x * (3.0 - 2.0 * x)


def _aa(amostras):
    if amostras <= 0:
        return "OFF"
    if amostras < 5:
        return "FXAA"
    return str(min(AA_OPCOES, key=lambda o: abs(o - amostras)))


def _fonte(plan_path):
    """Caminho do plano como foi dado, relativo à raiz do repositório quando dentro dela."""
    p = Path(plan_path)
    try:
        return p.resolve().relative_to(scene.RAIZ).as_posix()
    except ValueError:
        return str(plan_path)


def _cabeca():
    return bpy.data.objects[head.NOME_OBJETO]


def _resolucao(w, h):
    r = bpy.context.scene.render
    r.resolution_x, r.resolution_y, r.resolution_percentage = w, h, 100
    r.pixel_aspect_x = r.pixel_aspect_y = 1.0


def _formato_png():
    s = bpy.context.scene.render.image_settings
    s.media_type = "IMAGE"
    s.file_format = "PNG"
    s.color_mode = "RGB"
    s.color_depth = "8"


def _still(caminho):
    cena = bpy.context.scene
    cena.render.filepath = str(caminho)
    bpy.ops.render.render(write_still=True)


def _tela(cam, bvh, pontos):
    """{id: {"x", "y", "visible"}} dos marcadores na câmera, com a cena atual."""
    cena = bpy.context.scene
    frente = (cam.matrix_world.to_quaternion() @ Vector((0.0, 0.0, -1.0))).normalized()
    saida = {}
    for m in pontos:
        co = m.matrix_world.translation.copy()
        v = world_to_camera_view(cena, cam, co)
        x, y = v.x, 1.0 - v.y
        dentro = 0.0 <= x <= 1.0 and 0.0 <= y <= 1.0 and v.z > 0.0
        # Câmera ortográfica: o raio sai do plano da câmera, paralelo à direção dela.
        origem = co - frente * v.z
        acerto = bvh.ray_cast(origem, frente, max(0.0, v.z - TOLERANCIA))
        saida[m["hof_id"]] = {"x": round(x, 4), "y": round(y, 4), "visible": bool(dentro and acerto[0] is None)}
    return saida


def _bvh(obj):
    dg = bpy.context.evaluated_depsgraph_get()
    return BVHTree.FromObject(obj, dg)


def _video(obj, fase, caminho, amostras_aa):
    """Anima as shape keys quadro a quadro e grava o MP4 pela saída FFMPEG."""
    cena = bpy.context.scene
    blocos = obj.data.shape_keys.key_blocks
    sufixo = "_depois" if fase == "depois" else ""
    scene.set_phase(obj, fase)
    quadros = video_weights()
    for i, (expr, peso) in enumerate(quadros, start=1):
        for e in EXPRESSOES:
            b = blocos[e + sufixo]
            b.value = peso if e == expr else 0.0
            b.keyframe_insert("value", frame=i)
    cena.frame_start, cena.frame_end = 1, len(quadros)
    cena.render.fps, cena.render.fps_base = FPS, 1.0
    _resolucao(*VIDEO)
    s = cena.render.image_settings
    s.media_type = "VIDEO"
    s.file_format = "FFMPEG"
    ff = cena.render.ffmpeg
    ff.format = "MPEG4"
    ff.codec = "H264"
    ff.constant_rate_factor = "HIGH"
    ff.ffmpeg_preset = "GOOD"
    ff.gopsize = 12
    ff.audio_codec = "NONE"
    aa_antes = cena.display.render_aa
    cena.display.render_aa = amostras_aa
    cena.render.filepath = str(caminho)
    try:
        bpy.ops.render.render(animation=True)
    finally:
        cena.display.render_aa = aa_antes
        obj.data.shape_keys.animation_data_clear()
        cena.frame_set(1)
    return {"file": Path(caminho).name, "phase": fase, "fps": FPS, "frames": len(quadros),
            "width": VIDEO[0], "height": VIDEO[1]}


def render_all(out_dir, plan_path, still_samples: int = 8, video: bool = True) -> Path:
    """Renderiza as 12 imagens e os 2 vídeos, grava `cena.blend` e `manifest.json`."""
    inicio = time.monotonic()
    pasta = Path(out_dir)
    pasta.mkdir(parents=True, exist_ok=True)
    cena = bpy.context.scene
    # Remonta se a cena é de outro plano ou se o arquivo do plano mudou desde a montagem.
    if (head.NOME_OBJETO not in bpy.data.objects
            or cena.get("hof_plano") != str(Path(plan_path).resolve())
            or cena.get("hof_plano_sha256") != scene.plan_digest(plan_path)):
        scene.build_scene(plan_path)
    plano, pontos, avisos, cat = scene.load_points(plan_path)
    obj = _cabeca()
    # Mesmo cálculo da montagem: template mais pontos livres, com os mesmos avisos.
    pontos, p3d = scene.plan_points3d(obj, pontos, avisos)
    marcadores = scene.markers()
    cena.display.render_aa = _aa(still_samples)
    _resolucao(*IMAGEM)
    _formato_png()

    imagens = []
    telas = {}
    scene.show_markers(True)
    for fase in FASES:
        scene.set_phase(obj, fase)
        bvh = _bvh(obj)
        for vista in scene.VISTAS:
            cam = bpy.data.objects[scene.CAMERAS[vista]]
            cena.camera = cam
            arquivo = "%s_%s.png" % (fase, vista)
            _still(pasta / arquivo)
            telas[arquivo] = _tela(cam, bvh, marcadores)
            imagens.append({"file": arquivo, "phase": fase, "kind": "neutro", "view": vista,
                            "width": IMAGEM[0], "height": IMAGEM[1]})
    scene.show_markers(False)
    cena.camera = bpy.data.objects[scene.CAMERAS["frente"]]
    for fase in FASES:
        for expr in EXPRESSOES:
            scene.set_phase(obj, fase, expr, 1.0)
            arquivo = "%s_%s.png" % (fase, expr)
            _still(pasta / arquivo)
            imagens.append({"file": arquivo, "phase": fase, "kind": "expressao", "expression": expr,
                            "view": "frente", "width": IMAGEM[0], "height": IMAGEM[1]})
    t_imagens = time.monotonic() - inicio

    videos = []
    if video:
        for fase in FASES:
            videos.append(_video(obj, fase, pasta / ("%s.mp4" % fase), AA_VIDEO))
    t_videos = time.monotonic() - inicio - t_imagens

    # Estado final: antes, neutro, marcadores visíveis, câmera da frente.
    _resolucao(*IMAGEM)
    _formato_png()
    scene.set_phase(obj, "antes")
    scene.show_markers(True)
    bpy.ops.wm.save_as_mainfile(filepath=str(pasta / "cena.blend"), copy=True)

    saida_pontos = []
    for p in pontos:
        pid = scene.point_id(p)
        reg = cat.region(p.region) or {}
        trat = cat.treatment(p.treatment)
        info = p3d.get(plan.key3d(p))
        rotulo_regiao = reg.get("label", p.region)
        if p.free:
            rotulo = "Ponto livre · %s" % rotulo_regiao
        else:
            rotulo = cat.point_label(p.region, p.point_key) or p.point_key
        saida_pontos.append({
            "id": pid,
            "region": p.region,
            "region_label": rotulo_regiao,
            "side": p.side,
            "point_key": p.point_key,
            "label": rotulo,
            "treatment": p.treatment,
            "treatment_label": trat["label"] if trat else p.treatment,
            "amount": p.amount,
            "unit": p.unit,
            "color": scene.point_color(p, cat),
            "position": [round(c, 4) for c in info["position"]] if info else None,
            "screen": {arq: t[pid] for arq, t in telas.items() if pid in t},
        })

    manifest = {
        "version": 1,
        "plan": {"source": _fonte(plan_path), "id": plano.get("id"), "title": plano.get("title", "")},
        "generated_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "tools": {"blender": bpy.app.version_string.split()[0], "hof3d": hof3d.__version__},
        "disclaimer": AVISO,
        "views": list(scene.VISTAS),
        "expressions": list(EXPRESSOES),
        "images": imagens,
        "videos": videos,
        "points": saida_pontos,
        "warnings": avisos,
        "blend": "cena.blend",
    }
    caminho = pasta / "manifest.json"
    caminho.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print("hof3d: imagens em %.1f s, vídeos em %.1f s, total %.1f s"
          % (t_imagens, t_videos, time.monotonic() - inicio))
    return caminho
