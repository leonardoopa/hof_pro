"""Financeiro: preço fechado por terço completo e as colunas de origem (tratamento, região, terço) da linha do orçamento."""
import pytest

from apps.finance.models import BudgetItem, PriceItem

from .test_finance import API, budget, get_budget, item, make_plan, price

pytestmark = pytest.mark.django_db(transaction=True)

RULE = "Preço de terço completo precisa do terço e não leva região."


def third(client, auth, **over):
    body = {"name": "Botox — Terço superior completo", "treatment": "botox", "pricing": "terco", "group": "superior", "unit_price_cents": 120000}
    return price(client, auth, **(body | over))


def test_preco_terco_valida_regras(client, auth):
    ok = third(client, auth)
    assert (ok["pricing"], ok["group"], ok["region"], ok["unit_price_cents"]) == ("terco", "superior", None, 120000)
    unit = price(client, auth)  # padrão continua por unidade
    assert (unit["pricing"], unit["group"]) == ("unidade", None)

    base = {"name": "X", "treatment": "preenchimento", "unit_price_cents": 1000}
    for bad in (
        {"pricing": "terco"},  # terço sem grupo
        {"pricing": "terco", "group": "medio", "region": "malar"},  # terço com região
        {"pricing": "unidade", "group": "inferior"},  # unidade com grupo
        {"group": "superior"},  # unidade (padrão) com grupo
    ):
        r = client.post(f"{API}/price-items", json=base | bad, headers=auth)
        assert r.status_code == 422 and r.json()["detail"] == RULE, (bad, r.text)
    for bad in ({"pricing": "pacote", "group": "superior"}, {"pricing": "terco", "group": "pescoco"}):
        assert client.post(f"{API}/price-items", json=base | bad, headers=auth).status_code == 422, bad
    assert PriceItem.objects.filter(treatment="preenchimento").count() == 0

    # PATCH valida o estado final do preço
    for bad in ({"region": "testa"}, {"group": None}, {"pricing": "unidade"}, {"pricing": None}):
        assert client.patch(f"{API}/price-items/{ok['id']}", json=bad, headers=auth).status_code == 422, bad
    assert client.patch(f"{API}/price-items/{unit['id']}", json={"group": "medio"}, headers=auth).status_code == 422
    moved = client.patch(f"{API}/price-items/{ok['id']}", json={"group": "medio", "unit_price_cents": 90000}, headers=auth)
    assert moved.status_code == 200 and (moved.json()["group"], moved.json()["unit_price_cents"]) == ("medio", 90000)
    back = client.patch(f"{API}/price-items/{ok['id']}", json={"pricing": "unidade", "group": None, "region": "malar"}, headers=auth)
    assert back.status_code == 200 and (back.json()["pricing"], back.json()["group"], back.json()["region"]) == ("unidade", None, "malar")


def test_um_terco_ativo_por_tratamento_e_terco(client, auth, other_auth):
    first = third(client, auth)
    clash = client.post(f"{API}/price-items", json={"name": "Outro", "treatment": "botox", "pricing": "terco", "group": "superior", "unit_price_cents": 1}, headers=auth)
    assert clash.status_code == 409
    assert clash.json()["detail"] == "Já existe um preço ativo de Botox para Terço superior completo. Desative-o ou edite-o."
    # outro terço, outro tratamento, outro profissional e o preço genérico por unidade não colidem
    assert third(client, auth, group="medio")
    assert third(client, auth, treatment="preenchimento", name="Preenchimento — Terço superior completo")
    assert third(client, other_auth)
    assert price(client, auth, region=None)  # genérico por unidade (região nula) não é o terço
    # desativado libera a vaga; reativar com outro ativo é conflito; mudar para um terço ocupado também
    client.patch(f"{API}/price-items/{first['id']}", json={"active": False}, headers=auth)
    second = third(client, auth, name="Novo")
    assert client.patch(f"{API}/price-items/{first['id']}", json={"active": True}, headers=auth).status_code == 409
    medio = PriceItem.objects.get(owner__email="ana@clinica.com", treatment="botox", group="medio")
    assert client.patch(f"{API}/price-items/{medio.id}", json={"group": "superior"}, headers=auth).status_code == 409
    assert second["active"] is True


def test_from_plan_linhas_com_tratamento_e_regiao(client, auth, patient):
    price(client, auth, unit_price_cents=2500)
    plan = make_plan(client, auth, patient, [
        {"region": "testa", "treatment": "botox", "amount": 10},
        {"region": "glabela", "treatment": "botox", "amount": 20},
        {"region": "malar", "treatment": "preenchimento", "amount": 1},
    ])
    b = client.post(f"{API}/budgets/from-plan/{plan['id']}", headers=auth).json()
    assert [(i["description"], i["treatment"], i["region"], i["group"]) for i in b["items"]] == [
        ("Botox — Testa", "botox", "testa", ""),
        ("Botox — Glabela", "botox", "glabela", ""),
        ("Preenchimento — Malar", "preenchimento", "malar", ""),
    ]
    # linha manual fica sem a origem
    manual = budget(client, auth, patient, items=[item("Consulta")])
    assert [(i["treatment"], i["region"], i["group"]) for i in manual["items"]] == [("", "", "")]


def test_put_preserva_tratamento_regiao_grupo(client, auth, patient):
    price(client, auth, unit_price_cents=2500)
    plan = make_plan(client, auth, patient, [
        {"region": "testa", "treatment": "botox", "amount": 10},
        {"region": "glabela", "treatment": "botox", "amount": 20},
    ])
    b = client.post(f"{API}/budgets/from-plan/{plan['id']}", headers=auth).json()
    testa, glabela = b["items"]
    # quantidade e descrição editadas à mão; a origem acompanha a linha
    edited = {"id": testa["id"], "description": "Toxina na testa", "quantity": 12, "unit": "U", "unit_price_cents": 2500,
              "treatment": "botox", "region": "testa", "group": ""}
    # cliente antigo, sem os campos novos: a linha existente mantém a origem
    legacy = {"id": glabela["id"], "description": glabela["description"], "quantity": 20, "unit": "U", "unit_price_cents": 2500}
    package = {"description": "Botox — Terço superior completo", "quantity": 1, "unit": "terço", "unit_price_cents": 120000,
               "treatment": "botox", "region": "", "group": "superior"}
    r = client.put(f"{API}/budgets/{b['id']}", json={"items": [edited, legacy, package]}, headers=auth)
    assert r.status_code == 200, r.text
    got = [(i["description"], i["quantity"], i["treatment"], i["region"], i["group"]) for i in get_budget(client, auth, b["id"])["items"]]
    assert got == [
        ("Toxina na testa", 12, "botox", "testa", ""),
        ("Botox — Glabela", 20, "botox", "glabela", ""),
        ("Botox — Terço superior completo", 1, "botox", "", "superior"),
    ]
    assert BudgetItem.objects.get(pk=glabela["id"]).region == "glabela"

    body = {"items": [edited | {"group": "pescoco"}]}
    assert client.put(f"{API}/budgets/{b['id']}", json=body, headers=auth).status_code == 422
    assert client.put(f"{API}/budgets/{b['id']}", json={"items": [edited | {"region": "joelho"}]}, headers=auth).status_code == 422


def test_preco_terco_nao_entra_no_calculo_por_unidade(client, auth, patient):
    third(client, auth)  # região nula, como o genérico, mas não é preço por unidade
    plan = make_plan(client, auth, patient, [
        {"region": "testa", "treatment": "botox", "amount": 10},
        {"region": "glabela", "treatment": "botox", "amount": 20},
    ])
    b = client.post(f"{API}/budgets/from-plan/{plan['id']}", headers=auth).json()
    assert [(i["unit_price_cents"], i["total_cents"]) for i in b["items"]] == [(0, 0), (0, 0)] and len(b["warnings"]) == 2

    price(client, auth, unit_price_cents=2500)
    again = client.post(f"{API}/budgets/from-plan/{plan['id']}", headers=auth).json()
    assert [(i["quantity"], i["unit"], i["unit_price_cents"]) for i in again["items"]] == [(10, "U", 2500), (20, "U", 2500)]
    assert again["total_cents"] == 75000 and again["warnings"] == []
