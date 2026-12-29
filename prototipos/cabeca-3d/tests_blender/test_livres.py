"""Testes dos pontos livres (clicados na foto de referência) na cabeça 3D."""
import json
import math
import os
import tempfile

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

import hof3d
from hof3d import catalog as catalogo
from hof3d import geometry, head, plan, reference, scene, shapes

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LIVRE_DEMO = os.path.join(RAIZ, "plans", "livre-demo.json")
MISTO = os.path.join(RAIZ, "plans", "tests", "misto.json")
LIVRE_EM_FOTO = os.path.join(RAIZ, "plans", "tests", "livre_em_foto.json")

_CACHE = {}


def _ponto(region, x, y, treatment="preenchimento", amount=0.3, pid=1):
    unidade = "U" if treatment == "botox" else "ml"
    return {"id": pid, "region": region, "treatment": treatment, "x": x, "y": y, "amount": amount,
            "unit": unidade, "technique": "", "depth": "", "lot_id": None, "point_key": ""}


def _plano(pontos):
    return {"id": 99, "patient_id": 1, "photo_id": None, "title": "Teste livre", "points": pontos}


def _gravar_plano(plano):
    fd, caminho = tempfile.mkstemp(prefix="hof3d_livre_", suffix=".json")
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        json.dump(plano, f, ensure_ascii=False)
    return caminho


def _casar(plano):
    cat = catalogo.load_catalog()
    pontos, avisos = plan.match_points(plano, geometry.load_points2d(), cat)
    return pontos, avisos, cat


def _cabeca():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    return head.build_head()


def _modelo(region, side, point_key):
    for linha in reference.model_template():
        if (linha["region"], linha["side"], linha["point_key"]) == (region, side, point_key):
            return linha["x"], linha["y"]
    raise KeyError((region, side, point_key))


def _basis(obj):
    malha = obj.data
    co = np.empty(len(malha.vertices) * 3)
    malha.shape_keys.key_blocks["Basis"].data.foreach_get("co", co)
    return co.reshape(-1, 3)


def _modulo(obj, chave):
    return np.linalg.norm(shapes.vertex_displacement(obj, chave), axis=1)


def test_livre_no_lugar_do_sugerido():
    alvos = [("glabela", "C", "procero"), ("malar", "D", "lateral"), ("boca", "C", "comissura_e")]
    plano = _plano([_ponto(r, *_modelo(r, s, k), pid=i + 1) for i, (r, s, k) in enumerate(alvos)])
    pontos, avisos, _ = _casar(plano)
    assert avisos == [] and all(p.free for p in pontos)
    obj = _cabeca()
    livres = scene.locate_free_points(obj, pontos)
    p3d = geometry.load_points3d()
    assert len(livres) == 3
    for p, alvo in zip(pontos, alvos):
        assert (p.region, p.side) == alvo[:2], (p, alvo)
        pos = Vector(livres[plan.key3d(p)]["position"])
        esperado = Vector(p3d[alvo]["position"])
        assert (pos - esperado).length <= 0.3, (alvo, tuple(pos), tuple(esperado))


def _livre_demo():
    if not _CACHE:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        pasta = tempfile.mkdtemp(prefix="hof3d_livre_demo_")
        resultado = hof3d.build_scene(LIVRE_DEMO)
        caminho = hof3d.render_all(pasta, LIVRE_DEMO, video=False)
        with open(caminho, encoding="utf-8") as f:
            _CACHE.update(resultado=resultado, manifest=json.load(f),
                          marcadores=len(scene.markers()))
    return _CACHE


def test_livre_lado_d_na_esquerda():
    est = _livre_demo()
    m = est["manifest"]
    assert est["resultado"]["warnings"] == []
    assert est["marcadores"] == 12
    assert len(m["points"]) == 12
    assert m["warnings"] == []
    lados = {p["side"] for p in m["points"]}
    assert "D" in lados and "E" in lados, lados
    for p in m["points"]:
        assert p["point_key"] == ""
        assert p["label"] == "Ponto livre · " + p["region_label"], p["label"]
        assert p["position"] is not None and all(math.isfinite(c) for c in p["position"]), p["id"]
        tela = p["screen"]["antes_frente.png"]
        if p["side"] == "D":
            assert tela["x"] < 0.5, (p["id"], tela)
        elif p["side"] == "E":
            assert tela["x"] > 0.5, (p["id"], tela)


def test_livre_fora_da_area():
    plano = _plano([_ponto("testa", 0.5, 0.05, "botox", 2.0, 1), _ponto("platisma", 0.5, 0.98, "botox", 2.0, 2)])
    pontos, avisos, _ = _casar(plano)
    assert avisos == []
    obj = _cabeca()
    livres = scene.locate_free_points(obj, pontos)
    assert len(livres) == 2
    malha = obj.data
    bvh = BVHTree.FromPolygons([v.co for v in malha.vertices], [tuple(p.vertices) for p in malha.polygons])
    for p in pontos:
        pos = livres[plan.key3d(p)]["position"]
        assert all(math.isfinite(c) for c in pos), pos
        _, _, _, dist = bvh.find_nearest(Vector(pos))
        assert dist < 0.05, (p.region, pos, dist)


def test_livre_coordenada_invalida():
    plano = _plano([_ponto("malar", float("nan"), 0.6, pid=1), _ponto("malar", 0.329, 0.603, pid=2)])
    pontos, _, _ = _casar(plano)
    obj = _cabeca()
    avisos = []
    livres = scene.locate_free_points(obj, pontos, avisos)
    assert list(livres) == [plan.key3d(pontos[1])]
    assert avisos == [{
        "code": "coordenada_invalida",
        "message": "Ponto livre de malar com coordenada inválida; ele foi ignorado.",
        "region": "malar",
        "point_key": "",
    }], avisos

    caminho = _gravar_plano(plano)
    try:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        resultado = hof3d.build_scene(caminho)
    finally:
        os.remove(caminho)
    assert resultado["points"] == 1
    assert [a["code"] for a in resultado["warnings"]] == ["coordenada_invalida"]
    assert len(scene.markers()) == 1


def test_livre_duplicado():
    x, y = _modelo("boca", "C", "vermelhao_superior")
    caminho = _gravar_plano(_plano([_ponto("boca", x, y, amount=200.0, pid=1),
                                    _ponto("boca", x, y, amount=200.0, pid=2)]))
    try:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        resultado = hof3d.build_scene(caminho)
    finally:
        os.remove(caminho)
    assert resultado["points"] == 2 and resultado["warnings"] == []
    marcadores = scene.markers()
    assert len(marcadores) == 2
    a, b = (Vector(m["hof_base"]) for m in marcadores)
    assert (a - b).length > 0.1, "marcadores repetidos um em cima do outro"
    obj = bpy.data.objects[head.NOME_OBJETO]
    vol = _modulo(obj, "volume")
    assert vol.max() <= 0.6 + 1e-6, vol.max()
    assert vol.max() > 0.5, vol.max()
    assert resultado["summary"]["volume_points"] == 2


def test_misto_e_foto():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    misto = hof3d.build_scene(MISTO)
    assert misto["points"] == 4 and misto["warnings"] == []
    assert len(scene.markers()) == 4

    bpy.ops.wm.read_factory_settings(use_empty=True)
    foto = hof3d.build_scene(LIVRE_EM_FOTO)
    assert foto["points"] == 0
    assert len(scene.markers()) == 0
    assert [a["code"] for a in foto["warnings"]] == ["ponto_livre_em_foto"] * 2


def test_toxina_em_livre():
    x, y = _modelo("glabela", "C", "procero")
    pontos, _, cat = _casar(_plano([_ponto("glabela", x, y, "botox", 4.0, 1)]))
    obj = _cabeca()
    p3d = dict(geometry.load_points3d())
    livres = scene.locate_free_points(obj, pontos)
    p3d.update(livres)
    resumo = shapes.apply_plan(obj, pontos, p3d, cat)
    assert resumo["toxin_points"] == 1
    centro = np.asarray(livres[plan.key3d(pontos[0])]["position"])
    perto = np.linalg.norm(_basis(obj) - centro, axis=1) < 0.5
    assert perto.any()
    antes = _modulo(obj, "franzir")[perto]
    depois = _modulo(obj, "franzir_depois")[perto]
    assert antes.max() > 0.3, antes.max()
    assert depois.sum() <= 0.5 * antes.sum(), depois.sum() / antes.sum()
