"""Evolução dos últimos meses e mapa do mês, para a tela Relatórios."""

from datetime import datetime
from decimal import Decimal

import pytest
from django.utils import timezone

from apps.accounts.models import User
from apps.clinical.models import FacialPlan
from apps.finance.models import Budget, Payment
from apps.inventory.models import Application, Lot, Product
from apps.patients.models import Patient

pytestmark = pytest.mark.django_db(transaction=True)


def at(day: str, time: str = "12:00"):
    return timezone.make_aware(datetime.fromisoformat(f"{day}T{time}"))


@pytest.fixture
def user(client, auth):
    return User.objects.get(email="ana@clinica.com")


@pytest.fixture
def lot(user):
    product = Product.objects.create(owner=user, brand="Allergan", name="Botox", kind="toxina", unit="U")
    return Lot.objects.create(product=product, number="L1", expires_on=at("2030-01-01").date(), initial_quantity=500, balance=500)


def apply(user, lot, patient, when, region="testa", treatment="botox"):
    a = Application.objects.create(patient=patient, lot=lot, applied_by=user, amount=Decimal(2), unit="U", region=region, treatment=treatment)
    Application.objects.filter(pk=a.pk).update(applied_at=when)


def overview(client, auth, query="month=2026-06"):
    r = client.get(f"/api/reports/overview?{query}", headers=auth)
    assert r.status_code == 200, r.text
    return r.json()


def test_every_month_comes_even_without_data(client, auth, user, lot):
    maria, joana = (Patient.objects.create(owner=user, full_name=n) for n in ("Maria", "Joana"))
    apply(user, lot, maria, at("2026-06-10"))
    apply(user, lot, maria, at("2026-06-20"))
    apply(user, lot, joana, at("2026-06-30", "23:30"))  # último minuto do mês, no relógio da clínica
    apply(user, lot, maria, at("2026-04-01", "00:10"))
    apply(user, lot, maria, at("2025-12-31"))  # antes da janela
    budget = Budget.objects.create(owner=user, patient=maria, status="aprovado", approved_at=at("2026-06-01"))
    for cents, day in ((50_000, "2026-06-02"), (-20_000, "2026-06-03"), (10_000, "2026-03-15")):
        Payment.objects.create(budget=budget, amount_cents=cents, method="pix", paid_at=at(day), created_by=user)

    months = overview(client, auth)["months"]
    assert [m["month"] for m in months] == ["2026-01", "2026-02", "2026-03", "2026-04", "2026-05", "2026-06"]
    assert [m["patients"] for m in months] == [0, 0, 0, 1, 0, 2]
    assert [m["applications"] for m in months] == [0, 0, 0, 1, 0, 3]
    assert [m["received_cents"] for m in months] == [0, 0, 10_000, 0, 0, 30_000]  # o estorno desconta
    assert [m["month"] for m in overview(client, auth, "month=2026-02&months=3")["months"]] == ["2025-12", "2026-01", "2026-02"]


def test_regions_are_only_the_asked_month(client, auth, user, lot):
    maria = Patient.objects.create(owner=user, full_name="Maria")
    for region, treatment, day in (
        ("testa", "botox", "2026-06-10"), ("testa", "botox", "2026-06-10"), ("masseter", "botox", "2026-06-10"),
        ("masseter", "bioestimulador", "2026-06-12"), ("boca", "preenchimento", "2026-05-31"),
    ):
        apply(user, lot, maria, at(day), region, treatment)
    rows = [(r["region"], r["treatment"], r["applications"]) for r in overview(client, auth)["regions"]]
    assert sorted(rows) == [("masseter", "bioestimulador", 1), ("masseter", "botox", 1), ("testa", "botox", 2)]


def test_points_applied_without_a_lot_also_count(client, auth, user, lot, patient):
    """Quem não registra o lote atendeu do mesmo jeito: entra nos pacientes e no mapa, só não entra em produtos."""
    points = [
        {"region": "testa", "treatment": "botox", "x": 0.5, "y": 0.3, "amount": 4, "lot_id": lot.id},
        {"region": "testa", "treatment": "botox", "x": 0.4, "y": 0.3, "amount": 4},
        {"region": "boca", "treatment": "preenchimento", "x": 0.5, "y": 0.7, "amount": 0},  # sem dose: não foi aplicado
    ]
    plan = client.post(f"/api/patients/{patient['id']}/plans", json={"points": points}, headers=auth).json()
    client.post(f"/api/patients/{patient['id']}/plans", json={"points": points}, headers=auth)  # plano que ninguém aplicou
    r = client.post(f"/api/plans/{plan['id']}/apply", headers=auth)
    assert r.json()["without_lot"] == 1, r.text
    FacialPlan.objects.filter(pk=plan["id"]).update(applied_at=at("2026-06-10"))
    Application.objects.filter(plan_id=plan["id"]).update(applied_at=at("2026-06-10"))

    body = overview(client, auth)
    assert body["months"][-1]["applications"] == 2 and body["months"][-1]["patients"] == 1
    assert body["regions"] == [{"region": "testa", "treatment": "botox", "applications": 2}]
    monthly = client.get("/api/reports/monthly?month=2026-06", headers=auth).json()
    assert [(p["full_name"], p["applications"]) for p in monthly["patients"]] == [("Maria Paciente", 2)]
    assert (monthly["applications_count"], monthly["without_lot"]) == (2, 1)
    assert [(r["lot_number"], r["applications"]) for r in monthly["by_lot"]] == [("L1", 1)]


def test_owner_only_and_hidden_patients_stay_out(client, auth, other_auth, user, lot):
    hidden = Patient.objects.create(owner=user, full_name="Oculta", anonymized_at=timezone.now())
    apply(user, lot, hidden, at("2026-06-10"))
    mine = overview(client, auth)
    assert mine["months"][-1] == {"month": "2026-06", "patients": 0, "applications": 0, "received_cents": 0} and mine["regions"] == []

    apply(user, lot, Patient.objects.create(owner=user, full_name="Maria"), at("2026-06-10"))
    assert overview(client, auth)["months"][-1]["applications"] == 1
    assert overview(client, other_auth)["months"][-1]["applications"] == 0


def test_month_and_window_are_validated(client, auth):
    today = timezone.localdate()
    assert overview(client, auth, "")["months"][-1]["month"] == f"{today:%Y-%m}"
    for bad in ("month=2026-13", "month=202606", "month=0001-01", "month=9999-12", "month=2026-06&months=0", "month=2026-06&months=25"):
        assert client.get(f"/api/reports/overview?{bad}", headers=auth).status_code == 422
    assert client.get("/api/reports/overview").status_code == 401


def test_month_patients_come_in_alphabetical_order(client, auth, user, lot):
    for name in ("Zélia", "Álvaro", "bruna", "Carla"):
        apply(user, lot, Patient.objects.create(owner=user, full_name=name), at("2026-06-10"))
    rows = client.get("/api/reports/monthly?month=2026-06", headers=auth).json()["patients"]
    assert [r["full_name"] for r in rows] == ["Álvaro", "bruna", "Carla", "Zélia"]
