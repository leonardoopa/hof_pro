"""Lista de planos do paciente: as sessões anteriores que o planejamento mostra em mapas pequenos."""

import pytest

pytestmark = pytest.mark.django_db(transaction=True)

MAP_FIELDS = {"region", "treatment", "x", "y", "amount", "unit", "point_key"}


def save_plan(client, auth, patient, title, *points):
    body = {
        "title": title,
        "points": [
            {"region": region, "treatment": treatment, "x": 0.5, "y": 0.36, "amount": amount, "technique": "", "depth": ""}
            for region, treatment, amount in points
        ],
    }
    r = client.post(f"/api/patients/{patient['id']}/plans", json=body, headers=auth)
    assert r.status_code == 201, r.text
    return r.json()


def sessions(client, auth, patient):
    r = client.get(f"/api/patients/{patient['id']}/plans", headers=auth)
    assert r.status_code == 200, r.text
    return r.json()


def test_each_session_brings_the_points_that_were_used(client, auth, patient):
    save_plan(client, auth, patient, "Primeira", ("testa", "botox", 4), ("glabela", "botox", 0))
    save_plan(client, auth, patient, "Segunda", ("malar", "preenchimento", 0.5))

    newest, oldest = sessions(client, auth, patient)

    assert [newest["title"], oldest["title"]] == ["Segunda", "Primeira"]
    assert [(p["region"], p["amount"]) for p in newest["points"]] == [("malar", 0.5)]
    assert [(p["region"], p["amount"]) for p in oldest["points"]] == [("testa", 4)], "ponto sem dose não foi usado"


def test_points_carry_only_what_the_map_draws(client, auth, patient):
    save_plan(client, auth, patient, "Primeira", ("testa", "botox", 4))

    [session] = sessions(client, auth, patient)

    assert set(session["points"][0]) == MAP_FIELDS


def test_session_without_points_has_an_empty_map(client, auth, patient):
    save_plan(client, auth, patient, "Vazia")

    [session] = sessions(client, auth, patient)

    assert session["points"] == []


def test_hidden_patient_sends_no_map(client, auth, patient):
    save_plan(client, auth, patient, "Primeira", ("testa", "botox", 4))
    assert client.post(f"/api/patients/{patient['id']}/anonymize", headers=auth).status_code == 200

    [session] = sessions(client, auth, patient)

    assert session["points"] == []
    assert session["totals"]["total_units"] == 4, "os totais continuam, como antes"
