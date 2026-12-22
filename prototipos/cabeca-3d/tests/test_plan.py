"""Testes da leitura do plano, do cálculo de lados e do casamento com o template."""
import json
import re
from pathlib import Path

import pytest

from hof3d.catalog import load_catalog
from hof3d.plan import PlanPoint, assign_sides, load_plan, match_points

RAIZ = Path(__file__).resolve().parent.parent
PLANOS = RAIZ / "plans"
TESTES = PLANOS / "tests"


@pytest.fixture(scope="module")
def catalogo():
    return load_catalog()


@pytest.fixture(scope="module")
def template():
    return json.loads((RAIZ / "templates" / "canonical-2d.json").read_text(encoding="utf-8"))["points"]


def _casar(nome, catalogo, template, pasta=TESTES):
    plano = load_plan(pasta / nome)
    return plano, *match_points(plano, template, catalogo)


def _linhas_modelo():
    """Lê as linhas ['região', 'lado', 'chave', x, y] do MODEL_TEMPLATE do HOF PRO."""
    texto = (RAIZ / "vendor" / "hof_pro" / "modelFace.js").read_text(encoding="utf-8")
    padrao = re.compile(r"\['([a-z_]+)',\s*'([CDE])',\s*'([a-z0-9_]+)',\s*([\d.]+),\s*([\d.]+)\]")
    return [(r, s, k, float(x), float(y)) for r, s, k, x, y in padrao.findall(texto)]


def test_demo_casa_todos(catalogo, template):
    plano, casados, avisos = _casar("reference-demo.json", catalogo, template, PLANOS)
    assert len(casados) == 75
    assert avisos == []
    assert plano["title"] == "Demonstração"


def test_demo_quantidades(catalogo, template):
    _, casados, _ = _casar("reference-demo.json", catalogo, template, PLANOS)
    com_dose = [p for p in casados if p.amount > 0]
    botox = [p for p in com_dose if p.treatment == "botox"]
    preench = [p for p in com_dose if p.treatment == "preenchimento"]
    assert len(botox) == 5 + 1 + 4 + 6
    assert len(preench) == 2 + 4 + 1
    assert sum(p.amount for p in botox) == pytest.approx(5 * 2 + 4 + 4 * 4 + 6 * 2)
    assert sum(p.amount for p in preench) == pytest.approx(0.5 * 2 + 0.3 * 4 + 0.5)
    assert {p.unit for p in botox} == {"U"}
    assert {p.unit for p in preench} == {"ml"}
    # Os outros 52 pontos entram com quantidade zero, para o marcador aparecer.
    assert len(casados) - len(com_dose) == 75 - 23


def test_demo_totais_coerentes():
    plano = load_plan(PLANOS / "reference-demo.json")
    pontos = plano["points"]
    units = sum(p["amount"] for p in pontos if p["treatment"] == "botox")
    ml = sum(p["amount"] for p in pontos if p["treatment"] != "botox")
    areas = {p["region"] for p in pontos if p["amount"] > 0}
    assert plano["totals"]["total_units"] == pytest.approx(units)
    assert plano["totals"]["total_ml"] == pytest.approx(ml)
    assert plano["totals"]["areas"] == len(areas)


def test_quantidade_texto():
    plano = load_plan(TESTES / "quantidade_texto.json")
    assert [p["amount"] for p in plano["points"]] == [0.3, 0.3, 0.0]
    assert all(isinstance(p["amount"], float) for p in plano["points"])


@pytest.mark.parametrize(
    "bruto, esperado",
    [(0.3, 0.3), (2, 2.0), ("0,3", 0.3), ("0.3", 0.3), (" 1,5 ", 1.5), ("abc", 0.0), ("", 0.0),
     (None, 0.0), (True, 0.0), ("nan", 0.0), ("inf", 0.0), (float("nan"), 0.0)],
)
def test_quantidade_variantes(tmp_path, bruto, esperado):
    arq = tmp_path / "p.json"
    ponto = {"region": "nariz", "treatment": "botox", "x": 0.5, "y": 0.5, "point_key": "dorso"}
    if bruto is not None:
        ponto["amount"] = bruto
    arq.write_text(json.dumps({"points": [ponto]}), encoding="utf-8")
    assert load_plan(arq)["points"][0]["amount"] == esperado


def test_lados_iguais_ao_js(catalogo):
    plano = load_plan(PLANOS / "reference-demo.json")
    linhas = _linhas_modelo()
    assert len(linhas) == 75
    com_lado = assign_sides(plano["points"], catalogo.bilateral)
    assert len(com_lado) == len(linhas)
    for ponto, (regiao, lado, chave, x, y) in zip(com_lado, linhas):
        assert (ponto["region"], ponto["point_key"]) == (regiao, chave)
        assert ponto["side"] == lado, f"{regiao}.{chave}"
        assert (ponto["x"], ponto["y"]) == (x, y)


def test_assign_sides_nao_altera_a_entrada(catalogo):
    pontos = [{"region": "malar", "x": 0.2, "y": 0.5}, {"region": "testa", "x": 0.5, "y": 0.3}]
    saida = assign_sides(pontos, catalogo.bilateral)
    assert "side" not in pontos[0]
    assert [p["side"] for p in saida] == ["D", "C"]


def test_sem_testa_mento_usa_meio(catalogo, template):
    plano, casados, avisos = _casar("sem_testa_mento.json", catalogo, template)
    assert avisos == []
    assert [(p.region, p.side, p.x) for p in casados] == [("malar", "D", 0.4), ("malar", "E", 0.6)]
    lados = assign_sides(plano["points"], catalogo.bilateral)
    assert [p["side"] for p in lados] == ["D", "E"]


def test_centro_vem_de_testa_e_mento(catalogo):
    # Testa e mento em x = 0.3: o centro vira 0.3, então o ponto em 0.4 passa a ser E.
    pontos = [
        {"region": "testa", "x": 0.3, "y": 0.2},
        {"region": "mento", "x": 0.3, "y": 0.9},
        {"region": "malar", "x": 0.4, "y": 0.5},
        {"region": "malar", "x": 0.2, "y": 0.5},
    ]
    assert [p["side"] for p in assign_sides(pontos, catalogo.bilateral)] == ["C", "C", "E", "D"]


def test_ponto_desconhecido_avisa(catalogo, template):
    _, casados, avisos = _casar("ponto_desconhecido.json", catalogo, template)
    assert len(avisos) == 1
    aviso = avisos[0]
    assert aviso["code"] == "ponto_sem_casamento"
    assert aviso["region"] == "nariz"
    assert aviso["point_key"] == "xyz"
    assert "nariz.xyz" in aviso["message"]
    assert all(p.point_key != "xyz" for p in casados)
    assert len(casados) == 1


def test_sem_point_key_avisa(catalogo, template):
    _, casados, avisos = _casar("sem_point_key.json", catalogo, template)
    assert len(avisos) == 1
    assert avisos[0]["code"] == "ponto_sem_nome"
    assert avisos[0]["region"] == "malar"
    assert avisos[0]["point_key"] == ""
    assert all(p.point_key for p in casados)


def test_duplicado_vira_dois(catalogo, template):
    _, casados, avisos = _casar("duplicado.json", catalogo, template)
    assert avisos == []
    iguais = [p for p in casados if (p.region, p.side, p.point_key) == ("boca", "C", "vermelhao_superior")]
    assert len(iguais) == 2
    assert iguais[0].index != iguais[1].index


def test_vazio(catalogo, template):
    plano, casados, avisos = _casar("vazio.json", catalogo, template)
    assert plano["points"] == []
    assert casados == []
    assert avisos == []


def test_amount_zero_casa(catalogo, template):
    plano = {"points": [{"region": "nariz", "treatment": "preenchimento", "x": 0.5, "y": 0.5,
                         "amount": 0, "point_key": "dorso"}]}
    casados, avisos = match_points(plano, template, catalogo)
    assert avisos == []
    assert len(casados) == 1
    assert casados[0].amount == 0.0
    assert casados[0].unit == "ml"


def test_tratamento_desconhecido(catalogo, template):
    plano = {"points": [{"region": "nariz", "treatment": "laser", "x": 0.5, "y": 0.5,
                         "amount": 1, "point_key": "dorso"}]}
    casados, avisos = match_points(plano, template, catalogo)
    assert len(casados) == 1
    assert casados[0].treatment == "laser"
    assert casados[0].unit == ""
    assert len(avisos) == 1
    assert avisos[0]["code"] == "tratamento_desconhecido"
    assert avisos[0]["region"] == "nariz"
    assert avisos[0]["point_key"] == "dorso"


def test_index_e_a_posicao_no_plano(catalogo, template):
    # O ponto descartado ocupa a posição 1, então o seguinte mantém index 2.
    plano = {"points": [
        {"region": "nariz", "treatment": "botox", "x": 0.5, "y": 0.5, "amount": 1, "point_key": "dorso"},
        {"region": "nariz", "treatment": "botox", "x": 0.5, "y": 0.5, "amount": 1, "point_key": "xyz"},
        {"region": "nariz", "treatment": "botox", "x": 0.5, "y": 0.5, "amount": 1, "point_key": "ponta"},
    ]}
    casados, avisos = match_points(plano, template, catalogo)
    assert [p.index for p in casados] == [0, 2]
    assert len(avisos) == 1


def test_plan_point_e_congelado():
    p = PlanPoint("nariz", "C", "dorso", "botox", 1.0, "U", 0.5, 0.5, 0)
    with pytest.raises(Exception):
        p.amount = 2.0
