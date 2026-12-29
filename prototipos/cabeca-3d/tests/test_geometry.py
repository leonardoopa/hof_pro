"""Testes do módulo puro geometry: leitor de OBJ, troca de eixos e mapa 2D -> cena."""
import json
import os

from hof3d import geometry

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OBJ = os.path.join(RAIZ, "vendor", "mediapipe", "canonical_face_model.obj")
FACE_JSON = os.path.join(RAIZ, "vendor", "hof_pro", "canonical-face.json")


def _landmarks_xy():
    with open(FACE_JSON, encoding="utf-8") as f:
        dados = json.load(f)
    return [(p["x"], p["y"]) for p in dados["landmarks"]]


def test_read_obj():
    verts, faces = geometry.read_obj(OBJ)
    assert len(verts) == 468
    assert faces, "nenhuma face lida"
    for face in faces:
        assert len(face) >= 3
        for i in face:
            assert 0 <= i <= 467


def test_to_blender():
    assert geometry.to_blender((1.0, 2.0, 3.0)) == (1.0, -3.0, 2.0)


def test_fit_image_map():
    verts, _ = geometry.read_obj(OBJ)
    cena = [geometry.to_blender(v) for v in verts]
    mapa = geometry.fit_image_map(_landmarks_xy(), [(v[0], v[2]) for v in cena])
    assert mapa.residual_max < 0.01
    # O mapa leva o landmark de volta à posição (X, Z) do vértice.
    x, y = _landmarks_xy()[152]
    X, Z = mapa.to_scene(x, y)
    assert abs(X - cena[152][0]) < 0.01 and abs(Z - cena[152][2]) < 0.01


def test_lado_d_negativo():
    verts, _ = geometry.read_obj(OBJ)
    assert geometry.to_blender(verts[33])[0] < 0
    assert _landmarks_xy()[33][0] < 0.5


def test_load_points3d():
    pontos = geometry.load_points3d()
    assert len(pontos) == 75
    assert ("glabela", "C", "procero") in pontos
    p = pontos[("glabela", "C", "procero")]
    assert len(p["position"]) == 3 and len(p["normal"]) == 3
