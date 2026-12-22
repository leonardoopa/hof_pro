"""Teste de fumaça do Blender: render sem janela, saída de vídeo H.264 e numpy.

Se algum destes falhar, o resto do plano não funciona (todo render depende do
Workbench sem janela e todo vídeo depende da saída FFMPEG).
"""
import os
import tempfile

import bpy


def _cena_com_cubo(largura=64, altura=64):
    """Cena vazia com um cubo, uma câmera e o motor Workbench."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    cena = bpy.context.scene

    bpy.ops.mesh.primitive_cube_add(size=2.0, location=(0.0, 0.0, 0.0))

    # Frente da cabeça olha para -Y, então a câmera fica em -Y e olha para +Y.
    # Rotação X de 90 graus faz a câmera olhar para +Y (sem rotação ela olha para -Z).
    dados_camera = bpy.data.cameras.new("camera_teste")
    camera = bpy.data.objects.new("camera_teste", dados_camera)
    cena.collection.objects.link(camera)
    camera.location = (0.0, -8.0, 0.0)
    camera.rotation_euler = (1.5707963, 0.0, 0.0)
    cena.camera = camera

    cena.render.engine = "BLENDER_WORKBENCH"
    cena.render.resolution_x = largura
    cena.render.resolution_y = altura
    cena.render.resolution_percentage = 100
    return cena


def test_render_workbench_sem_janela():
    cena = _cena_com_cubo()
    with tempfile.TemporaryDirectory() as pasta:
        destino = os.path.join(pasta, "cubo.png")
        cena.render.image_settings.file_format = "PNG"
        cena.render.filepath = destino
        bpy.ops.render.render(write_still=True)
        assert os.path.exists(destino), "o PNG não foi gravado"
        assert os.path.getsize(destino) > 0, "o PNG está vazio"


def test_saida_video():
    cena = _cena_com_cubo()
    with tempfile.TemporaryDirectory() as pasta:
        # Blender 5.x: o tipo de mídia vem antes do formato de arquivo.
        # image_settings.media_type = 'VIDEO' e depois file_format = 'FFMPEG'.
        cena.render.image_settings.media_type = "VIDEO"
        cena.render.image_settings.file_format = "FFMPEG"
        cena.render.ffmpeg.format = "MPEG4"
        cena.render.ffmpeg.codec = "H264"
        cena.render.ffmpeg.constant_rate_factor = "MEDIUM"
        cena.render.fps = 24
        cena.frame_start = 1
        cena.frame_end = 3
        base = os.path.join(pasta, "cubo")
        cena.render.filepath = base
        bpy.ops.render.render(animation=True)
        arquivos = [f for f in os.listdir(pasta) if f.endswith(".mp4")]
        assert arquivos, "nenhum .mp4 foi gravado (achei: %s)" % os.listdir(pasta)
        assert os.path.getsize(os.path.join(pasta, arquivos[0])) > 0, "o .mp4 está vazio"


def test_numpy_disponivel():
    import numpy

    assert numpy.zeros(3).shape == (3,)
