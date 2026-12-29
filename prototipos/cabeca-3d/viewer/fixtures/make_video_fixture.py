"""(Blender) Gera os dois MP4 minúsculos da fixture viewer/fixtures/demo-video/.

Uso, a partir da raiz do repositório:

    /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup \
        --python-exit-code 1 -P viewer/fixtures/make_video_fixture.py

São 64x64, 24 fps, 72 quadros (3 s), H.264 em .mp4, só com a cor de fundo
mudando entre antes e depois. Servem para testar o botão único de tocar e a
sincronia do currentTime na página. Rode make_fixture.py antes (ele monta o
manifest e as imagens da mesma pasta).
"""

from pathlib import Path

import bpy

DESTINO = Path(__file__).resolve().parent / "demo-video"

cena = bpy.context.scene
cena.render.resolution_x = 64
cena.render.resolution_y = 64
cena.render.resolution_percentage = 100
cena.render.fps = 24
cena.frame_start, cena.frame_end = 1, 72
cena.render.engine = "BLENDER_WORKBENCH"
cena.render.image_settings.media_type = "VIDEO"
cena.render.image_settings.file_format = "FFMPEG"
cena.render.ffmpeg.format = "MPEG4"
cena.render.ffmpeg.codec = "H264"

DESTINO.mkdir(parents=True, exist_ok=True)
for nome, cor in (("antes", (0.62, 0.62, 0.62)), ("depois", (0.48, 0.46, 0.54))):
    cena.world.color = cor
    cena.render.filepath = str(DESTINO / f"{nome}.mp4")
    bpy.ops.render.render(animation=True)
    print(f"vídeo gerado: {cena.render.filepath}")
