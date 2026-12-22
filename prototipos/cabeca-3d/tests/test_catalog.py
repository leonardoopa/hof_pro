"""Testes do catálogo de regiões e tratamentos (templates/catalog.json)."""
from hof3d.catalog import Catalog, load_catalog


def test_catalogo():
    cat = load_catalog()
    assert isinstance(cat, Catalog)
    assert len(cat.regions) == 19
    assert len(cat.bilateral) == 14
    assert cat.treatment("botox")["unit"] == "U"
    assert "malar" in cat.bilateral
    assert "testa" not in cat.bilateral
    assert cat.point_label("glabela", "procero") == "Prócero"


def test_consultas_ausentes():
    cat = load_catalog()
    assert cat.region("nao_existe") is None
    assert cat.treatment("nao_existe") is None
    assert cat.region("malar")["label"] == "Malar"
    # Ponto sem nome, ponto inexistente e região inexistente devolvem "".
    assert cat.point_label("glabela", "") == ""
    assert cat.point_label("glabela", "xyz") == ""
    assert cat.point_label("nao_existe", "procero") == ""


def test_ganho_de_volume():
    cat = load_catalog()
    assert cat.volume_gain("preenchimento") == 1.0
    assert cat.volume_gain("skinbooster") == 0.3
    # Toxina e tratamento desconhecido não têm ganho de volume.
    assert cat.volume_gain("botox") == 0.0
    assert cat.volume_gain("nao_existe") == 0.0
