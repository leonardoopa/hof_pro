"""Testes das shape keys: volume, expressões e expressões atenuadas pela toxina."""
import dataclasses
import os

import bpy
import numpy as np

from hof3d import catalog as catalogo
from hof3d import effects, geometry, head, plan, shapes

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEMO = os.path.join(RAIZ, "plans", "reference-demo.json")
DUPLICADO = os.path.join(RAIZ, "plans", "tests", "duplicado.json")

CHAVES = ["Basis", "volume", "franzir", "franzir_depois", "surpresa", "surpresa_depois", "sorriso", "sorriso_depois"]


def _pontos(plano):
    cat = catalogo.load_catalog()
    pontos, _ = plan.match_points(plano, geometry.load_points2d(), cat)
    return pontos, cat


def _montar(plano):
    """Cabeça nova numa cena vazia com o plano aplicado. Devolve (obj, resumo, pontos3d)."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    obj = head.build_head()
    pontos, cat = _pontos(plano)
    p3d = geometry.load_points3d()
    resumo = shapes.apply_plan(obj, pontos, p3d, cat)
    return obj, resumo, p3d


def _basis(obj):
    malha = obj.data
    co = np.empty(len(malha.vertices) * 3)
    malha.shape_keys.key_blocks["Basis"].data.foreach_get("co", co)
    return co.reshape(-1, 3)


def _perto(obj, posicao, raio):
    """Máscara dos vértices a menos de `raio` cm da posição dada."""
    mascara = np.linalg.norm(_basis(obj) - np.asarray(posicao), axis=1) < raio
    assert mascara.any(), "nenhum vértice perto de %s" % (posicao,)
    return mascara


def _modulo(obj, chave):
    return np.linalg.norm(shapes.vertex_displacement(obj, chave), axis=1)


def test_shape_keys_criadas():
    obj, resumo, _ = _montar(plan.load_plan(DEMO))
    assert [k.name for k in obj.data.shape_keys.key_blocks] == CHAVES
    assert resumo["volume_points"] > 0 and resumo["toxin_points"] > 0
    assert 0 < resumo["volume_max"] <= 0.6
    assert shapes.vertex_displacement(obj, "volume").shape == (len(obj.data.vertices), 3)


def test_volume_no_labio():
    obj, _, p3d = _montar(plan.load_plan(DEMO))
    vol = _modulo(obj, "volume")
    labio = _perto(obj, p3d[("boca", "C", "vermelhao_superior")]["position"], 0.3)
    testa = _perto(obj, p3d[("testa", "C", "frontal_central")]["position"], 0.5)
    assert vol[labio].max() > 0.1, vol[labio].max()
    assert vol[testa].max() < 0.005, vol[testa].max()


def test_malar_nao_invade_sulco_nem_labio():
    """O volume do malar (raio largo fora da boca) não chega ao sulco nasolabial nem à comissura."""
    obj, _, p3d = _montar(plan.load_plan(DEMO))
    vol = _modulo(obj, "volume")
    malar = _perto(obj, p3d[("malar", "D", "medial")]["position"], 0.5)
    assert vol[malar].max() > 0.2, vol[malar].max()
    for chave in (("nasolabial", "D", "sulco"), ("boca", "C", "comissura_d")):
        perto = _perto(obj, p3d[chave]["position"], 0.3)
        assert vol[perto].max() < 0.005, (chave, vol[perto].max())


def _normais_triangulos(co, tris):
    a, b, c = co[tris[:, 0]], co[tris[:, 1]], co[tris[:, 2]]
    n = np.cross(b - a, c - a)
    return n / np.maximum(np.linalg.norm(n, axis=1), 1e-12)[:, None]


def test_volume_teto():
    plano = plan.load_plan(DUPLICADO)
    extra = dict(plano["points"][0], id=3, amount=200.0)
    plano["points"].append(extra)
    obj, resumo, p3d = _montar(plano)
    vol = _modulo(obj, "volume")
    assert vol.max() <= 0.6 + 1e-6, vol.max()
    assert resumo["volume_max"] <= 0.6 + 1e-6
    assert vol.max() > 0.5, "o teto deveria ser atingido com 200 ml"

    # Nenhum triângulo perto do ponto vira de costas em relação a Basis.
    malha = obj.data
    malha.calc_loop_triangles()
    tris = np.empty(len(malha.loop_triangles) * 3, dtype=np.int32)
    malha.loop_triangles.foreach_get("vertices", tris)
    tris = tris.reshape(-1, 3)
    base = _basis(obj)
    depois = base + shapes.vertex_displacement(obj, "volume")
    centro = np.asarray(p3d[("boca", "C", "vermelhao_superior")]["position"])
    perto = np.linalg.norm(base[tris].mean(axis=1) - centro, axis=1) < 4.0
    dots = np.sum(_normais_triangulos(base, tris) * _normais_triangulos(depois, tris), axis=1)
    assert dots[perto].min() > 0.0, "%d triângulos invertidos" % int((dots[perto] <= 0).sum())


def test_toxina_reduz_franzir():
    obj, _, p3d = _montar(plan.load_plan(DEMO))
    perto = _perto(obj, p3d[("glabela", "C", "procero")]["position"], 0.5)
    antes = _modulo(obj, "franzir")[perto]
    depois = _modulo(obj, "franzir_depois")[perto]
    assert antes.max() > 0.3, "franzir mexe pouco no prócero: %.3f" % antes.max()
    assert depois.sum() <= 0.5 * antes.sum(), depois.sum() / antes.sum()
    assert np.all(depois <= antes + 1e-9)


def test_toxina_reduz_surpresa():
    obj, _, p3d = _montar(plan.load_plan(DEMO))
    perto = _perto(obj, p3d[("testa", "C", "frontal_central")]["position"], 0.5)
    antes = _modulo(obj, "surpresa")[perto]
    depois = _modulo(obj, "surpresa_depois")[perto]
    assert antes.max() > 0.3, "surpresa mexe pouco na testa: %.3f" % antes.max()
    assert depois.sum() <= 0.6 * antes.sum(), depois.sum() / antes.sum()
    assert np.all(depois <= antes + 1e-9)


def test_expressoes_sem_inverter_triangulos():
    """Expressões no pico (antes e depois) não viram triângulo nenhum de costas."""
    obj, _, _ = _montar(plan.load_plan(DEMO))
    malha = obj.data
    malha.calc_loop_triangles()
    tris = np.empty(len(malha.loop_triangles) * 3, dtype=np.int32)
    malha.loop_triangles.foreach_get("vertices", tris)
    tris = tris.reshape(-1, 3)
    base = _basis(obj)
    n_base = _normais_triangulos(base, tris)
    for chave in CHAVES[2:]:
        n = _normais_triangulos(base + shapes.vertex_displacement(obj, chave), tris)
        dots = np.sum(n_base * n, axis=1)
        assert dots.min() > 0.0, "%s: %d triângulos invertidos" % (chave, int((dots <= 0).sum()))


def test_sem_toxina_igual():
    obj, _, p3d = _montar(plan.load_plan(DEMO))
    perto = np.zeros(len(obj.data.vertices), dtype=bool)
    for chave in ("lateral", "medial"):
        perto |= _perto(obj, p3d[("malar", "D", chave)]["position"], 0.6)
    antes = shapes.vertex_displacement(obj, "sorriso")[perto]
    depois = shapes.vertex_displacement(obj, "sorriso_depois")[perto]
    assert np.linalg.norm(antes, axis=1).max() > 0.05, "sorriso não mexe no malar"
    assert np.linalg.norm(depois - antes, axis=1).max() < 0.01


def test_amount_zero_sem_efeito():
    plano = plan.load_plan(DEMO)
    plano["points"] = [dict(p, amount=0.0) for p in plano["points"]]
    obj, resumo, _ = _montar(plano)
    assert resumo["volume_points"] == 0 and resumo["toxin_points"] == 0
    assert resumo["volume_max"] == 0
    assert _modulo(obj, "volume").max() == 0
    for nome in ("franzir", "surpresa", "sorriso"):
        antes = shapes.vertex_displacement(obj, nome)
        assert np.abs(antes).max() > 0.05, nome
        assert np.array_equal(shapes.vertex_displacement(obj, nome + "_depois"), antes), nome


def test_ponto_sem_unidade_sem_efeito():
    """Tratamento desconhecido (unit "") não mexe na malha."""
    pontos, cat = _pontos(plan.load_plan(DUPLICADO))
    sem_unidade = [dataclasses.replace(p, unit="") for p in pontos]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    obj = head.build_head()
    resumo = shapes.apply_plan(obj, sem_unidade, geometry.load_points3d(), cat)
    assert resumo["volume_points"] == 0
    assert _modulo(obj, "volume").max() == 0


def test_reaplicar_substitui():
    """Aplicar de novo recria as chaves a partir da mesma Basis."""
    obj, _, _ = _montar(plan.load_plan(DEMO))
    primeiro = shapes.vertex_displacement(obj, "volume").copy()
    pontos, cat = _pontos(plan.load_plan(DEMO))
    shapes.apply_plan(obj, pontos, geometry.load_points3d(), cat)
    assert [k.name for k in obj.data.shape_keys.key_blocks] == CHAVES
    assert np.allclose(shapes.vertex_displacement(obj, "volume"), primeiro)


def test_falloff_vetorizado_igual_ao_puro():
    """`shapes._falloff` (numpy) dá o mesmo que `effects.falloff` (escalar)."""
    for r in (0.0, 0.5, 1.0, 2.37):
        d = np.array([0.0, 0.1, 0.3, 0.49, 0.5, 0.99, 1.0, 1.5, 2.0, 2.36, 2.37, 5.0])
        esperado = np.array([effects.falloff(float(x), r) for x in d])
        assert np.allclose(shapes._falloff(d, r), esperado, rtol=0, atol=1e-12), r
