"""Testes da cabeça no Blender: malha, material e pontos do template em 3D."""
import json
import os

import bpy
from mathutils.bvhtree import BVHTree

from hof3d import geometry, head

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CANONICO_3D = os.path.join(RAIZ, "templates", "canonical-3d.json")


def _cabeca():
    """Monta a cabeça numa cena vazia (uma vez por teste, para não depender da ordem)."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    return head.build_head()


def _bvh(obj):
    malha = obj.data
    return BVHTree.FromPolygons([v.co.copy() for v in malha.vertices], [tuple(p.vertices) for p in malha.polygons])


def _versionado():
    with open(CANONICO_3D, encoding="utf-8") as f:
        return json.load(f)["points"]


def test_cabeca_existe():
    obj = _cabeca()
    assert obj.name == "Cabeca"
    assert len(obj.data.vertices) > 5000
    assert len(obj["landmarks"]) == 468 * 3
    assert obj.data.materials[0].name == "Argila"
    assert tuple(round(c, 4) for c in obj.data.materials[0].diffuse_color) == (0.62, 0.62, 0.62, 1.0)
    assert all(p.use_smooth for p in obj.data.polygons)
    assert len(obj.modifiers) == 0, "a subdivisão deve estar aplicada"
    # landmark() devolve a posição original do vértice canônico, já em eixos do Blender.
    verts, _ = geometry.read_obj(geometry.OBJ_PADRAO)
    esperado = geometry.to_blender(verts[33])
    assert (head.landmark(obj, 33) - __import__("mathutils").Vector(esperado)).length < 1e-5


def test_bake_igual_versionado():
    obj = _cabeca()
    novos = {(p["region"], p["side"], p["point_key"]): p for p in head.bake_points(obj)}
    versionados = _versionado()
    assert len(versionados) == 75 and len(novos) == 75
    for p in versionados:
        n = novos[(p["region"], p["side"], p["point_key"])]
        d = max(abs(a - b) for a, b in zip(n["position"], p["position"]))
        assert d < 0.01, "%s.%s.%s mudou %.4f cm" % (p["region"], p["side"], p["point_key"], d)


def test_pontos_na_superficie():
    bvh = _bvh(_cabeca())
    for p in _versionado():
        _, _, _, dist = bvh.find_nearest(p["position"])
        assert dist < 0.05, "%s.%s.%s a %.3f cm da superfície" % (p["region"], p["side"], p["point_key"], dist)


def test_platisma_no_pescoco():
    obj = _cabeca()
    queixo_z = head.landmark(obj, 152).z
    verts, _ = geometry.read_obj(geometry.OBJ_PADRAO)
    rosto = [geometry.to_blender(v) for v in verts]
    platisma = [p for p in _versionado() if p["region"] == "platisma"]
    assert len(platisma) == 6
    for p in platisma:
        x, y, z = p["position"]
        # Abaixo do contorno da mandíbula naquele X: o raio passa por baixo do rosto
        # e acerta a casca (pescoço), não a malha do rosto.
        mandibula_z = min(v[2] for v in rosto if abs(v[0] - x) < 0.75)
        assert z < mandibula_z, "%s.%s acima da mandíbula (%.2f >= %.2f)" % (p["side"], p["point_key"], z, mandibula_z)
        if p["point_key"] == "banda":
            assert z < queixo_z, "banda %s acima do queixo" % p["side"]


def test_frente_para_menos_y():
    ponta = [p for p in _versionado() if (p["region"], p["side"], p["point_key"]) == ("nariz", "C", "ponta")]
    assert ponta, "nariz.C.ponta não está no canonical-3d.json"
    assert ponta[0]["normal"][1] < -0.7
