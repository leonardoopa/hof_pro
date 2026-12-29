"""Contadores do menu e a tela Hoje."""

from datetime import date, datetime, time, timedelta
from decimal import Decimal

import pytest
from django.utils import timezone

from api import today_logic
from apps.accounts.models import User
from apps.audit.models import AccessLog
from apps.clinical.models import FacialPlan, PlanPoint
from apps.finance.models import Budget, BudgetItem, Payment
from apps.inventory.models import Application, Lot, Product
from apps.patients.models import Patient
from apps.scheduling.models import Appointment

from .test_overview import answer, make_plan

pytestmark = pytest.mark.django_db(transaction=True)


# ---- helpers ----
def make_lot(user, days, balance=10, kind="toxina", number="L1"):
    product, _ = Product.objects.get_or_create(
        owner=user, brand="Marca", name=f"Produto {kind}", defaults={"kind": kind, "unit": "U" if kind == "toxina" else "ml"}
    )
    return Lot.objects.create(
        product=product, number=number, expires_on=timezone.localdate() + timedelta(days=days), initial_quantity=balance or 10, balance=balance
    )


def apply(patient, lot, days_ago):
    a = Application.objects.create(
        patient=patient, lot=lot, applied_by=patient.owner, amount=Decimal("10"), unit=lot.product.unit, region="testa", treatment="botox"
    )
    Application.objects.filter(pk=a.pk).update(applied_at=timezone.now() - timedelta(days=days_ago))
    return a


@pytest.fixture
def user(auth):
    return User.objects.get(email="ana@clinica.com")


@pytest.fixture
def other_user(other_auth):
    return User.objects.get(email="bruno@clinica.com")


# ---- contadores do menu ----
def test_nav_counts_start_at_zero(client, auth):
    r = client.get("/api/nav-counts", headers=auth)
    assert r.status_code == 200, r.text
    assert r.json() == {"returns_overdue": 0, "pending_high": 0, "lots_alert": 0}


def test_nav_counts_count_only_what_needs_action_and_only_own(client, auth, user, other_auth, other_user):
    maria = Patient.objects.create(owner=user, full_name="Maria Vencida")
    paula = Patient.objects.create(owner=user, full_name="Paula Próxima")
    lot = make_lot(user, days=300)
    apply(maria, lot, 130)  # toxina vence em 120 dias: atrasada
    apply(paula, lot, 100)  # ainda vai vencer: não conta
    make_lot(user, days=-1, number="VENCIDO")
    make_lot(user, days=30, number="VENCENDO")
    make_lot(user, days=31, number="FORA")
    make_lot(user, days=5, balance=0, number="SEM-SALDO")
    plan = FacialPlan.objects.create(patient=maria, created_by=user, applied_at=timezone.now())
    PlanPoint.objects.create(plan=plan, region="testa", treatment="preenchimento", x=0.5, y=0.3, amount=Decimal("4"), unit="ml")
    # aplicado sem anamnese e sem termo: duas pendências altas; sem lote: pendência média, que não entra na conta

    assert client.get("/api/nav-counts", headers=auth).json() == {"returns_overdue": 1, "pending_high": 2, "lots_alert": 2}
    assert client.get("/api/nav-counts", headers=other_auth).json() == {"returns_overdue": 0, "pending_high": 0, "lots_alert": 0}


def test_nav_counts_need_login(client):
    assert client.get("/api/nav-counts").status_code == 401


# ---- fila do dia ----
def visit(user, days, at="09:00", patient=None, status="agendado", kind="Toxina", **lead):
    """Horário no relógio da clínica: `days` a partir de hoje, `at` em hh:mm, meia hora de duração."""
    start = timezone.make_aware(datetime.combine(timezone.localdate() + timedelta(days=days), time.fromisoformat(at)))
    return Appointment.objects.create(
        owner=user, patient=patient, starts_at=start, ends_at=start + timedelta(minutes=30), kind=kind, status=status, **lead
    )


def today(client, auth):
    r = client.get("/api/today", headers=auth)
    assert r.status_code == 200, r.text
    return r.json()


@pytest.fixture
def maria(user):
    return Patient.objects.create(owner=user, full_name="Maria Souza", phone="(11) 98888-7777", birth_date=date(1990, 1, 1))


def test_today_starts_empty(client, auth):
    assert today(client, auth) == {
        "date": timezone.localdate().isoformat(), "visits": [], "next_day": None, "reviews": [],
        "returns": {"count": 0, "items": []}, "pending": {"count": 0, "items": []},
        "lots": {"expired": [], "expiring": []}, "open_balance": {"cents": 0, "budgets": 0, "items": []},
    }


def test_today_lists_own_visits_in_order_without_the_cancelled(client, auth, user, other_user, maria):
    late = visit(user, 0, "15:00", maria)
    early = visit(user, 0, "08:00", maria, status="realizado")
    visit(user, 0, "10:00", maria, status="cancelado")
    visit(user, -1, "10:00", maria)
    visit(other_user, 0, "11:00", lead_name="De outro profissional")
    assert [v["id"] for v in today(client, auth)["visits"]] == [early.id, late.id]


def test_today_visit_brings_what_must_be_seen_before_starting(client, auth, user, maria):
    answer(maria, alergias="Dipirona")
    make_plan(maria, "botox")
    visit(user, 0, patient=maria, notes="Prefere a sala 2")
    row = today(client, auth)["visits"][0]
    assert (row["name"], row["phone"], row["hidden"], row["kind"], row["notes"]) == ("Maria Souza", "(11) 98888-7777", False, "Toxina", "Prefere a sala 2")
    now = timezone.localdate()
    assert row["age"] == now.year - 1990
    assert row["overview"]["alerts"][0]["detail"] == "Dipirona"
    assert row["overview"]["terms_missing"] == ["Toxina botulínica"]
    assert [p["treatment"] for p in row["overview"]["plan"]["points"]] == ["botox"]


def test_today_masks_a_patient_with_hidden_data(client, auth, user, maria):
    answer(maria, alergias="Dipirona")
    make_plan(maria, "botox")
    visit(user, 0, patient=maria, notes="Filha da Joana")
    client.post(f"/api/patients/{maria.id}/anonymize", headers=auth)
    row = today(client, auth)["visits"][0]
    assert (row["name"], row["phone"], row["age"], row["notes"], row["hidden"]) == ("Dados ocultos", "", None, "", True)
    assert row["patient_id"] == maria.id
    assert row["overview"]["alerts"][0]["label"] == "Alergia" and row["overview"]["alerts"][0]["detail"] == ""
    assert row["overview"]["plan"] is None


def test_today_lead_has_contact_and_no_record(client, auth, user):
    visit(user, 0, lead_name="Rita Nova", lead_phone="(11) 97777-0000", kind="Avaliação")
    row = today(client, auth)["visits"][0]
    assert (row["patient_id"], row["name"], row["phone"], row["overview"]) == (None, "Rita Nova", "(11) 97777-0000", None)


def test_next_day_is_the_first_one_with_visits_within_a_week(client, auth, user, maria):
    visit(user, 8, patient=maria)
    assert today(client, auth)["next_day"] is None
    visit(user, 3, "08:00", patient=maria, status="cancelado")
    second = visit(user, 5, "16:00", patient=maria, status="confirmado")
    first = visit(user, 5, "09:00", patient=maria)
    visit(user, 6, patient=maria)
    next_day = today(client, auth)["next_day"]
    assert next_day["date"] == (timezone.localdate() + timedelta(days=5)).isoformat()
    assert [v["id"] for v in next_day["visits"]] == [first.id, second.id]


@pytest.mark.parametrize(("days", "listed"), [(11, False), (12, True), (30, True), (31, False)])
def test_review_window(client, auth, maria, days, listed):
    make_plan(maria, "botox", applied_days_ago=days)
    rows = today(client, auth)["reviews"]
    assert [(r["patient_id"], r["days"]) for r in rows] == ([(maria.id, days)] if listed else [])


def test_review_counts_from_the_last_toxin_only(client, auth, user, maria):
    make_plan(maria, "botox", applied_days_ago=20)
    make_plan(maria, "botox", applied_days_ago=5)  # aplicou de novo: a revisão é da última
    joana = Patient.objects.create(owner=user, full_name="Joana Lima")
    make_plan(joana, "preenchimento", applied_days_ago=15)  # não é toxina
    vera = Patient.objects.create(owner=user, full_name="Vera Dias")
    make_plan(vera, "botox", applied_days_ago=15)
    make_plan(vera, "preenchimento", applied_days_ago=3)  # outro tratamento depois não tira da lista
    assert [r["name"] for r in today(client, auth)["reviews"]] == ["Vera Dias"]


def test_review_leaves_out_who_is_booked_or_was_already_seen(client, auth, user):
    def patient(name):
        p = Patient.objects.create(owner=user, full_name=name)
        make_plan(p, "botox", applied_days_ago=20)
        return p

    visit(user, 4, patient=patient("Com horário"))
    visit(user, -5, patient=patient("Já voltou"), status="realizado")
    visit(user, 4, "10:00", patient=patient("Cancelou"), status="cancelado")
    visit(user, -15, patient=patient("Voltou cedo demais"), status="realizado")  # quinto dia: ainda não é a revisão
    visit(user, -4, patient=patient("Faltou"), status="faltou")
    archived = patient("Arquivada")
    Patient.objects.filter(pk=archived.pk).update(archived_at=timezone.now())
    assert sorted(r["name"] for r in today(client, auth)["reviews"]) == ["Cancelou", "Faltou", "Voltou cedo demais"]


def test_review_masks_a_patient_with_hidden_data(client, auth, maria):
    make_plan(maria, "botox", applied_days_ago=20)
    client.post(f"/api/patients/{maria.id}/anonymize", headers=auth)
    row = today(client, auth)["reviews"][0]
    assert (row["name"], row["phone"], row["hidden"]) == ("Dados ocultos", "", True)


def test_today_counts_what_is_waiting(client, auth, user, maria):
    lot = make_lot(user, days=300)
    apply(maria, lot, 130)  # retorno vencido há 10 dias
    make_plan(maria, "preenchimento", applied_days_ago=60)  # aplicado sem anamnese e sem termo: duas pendências altas
    make_lot(user, days=-2, number="VENCIDO")
    make_lot(user, days=9, number="VENCENDO")
    for total, paid, status in ((90_000, 30_000, "aprovado"), (50_000, 50_000, "aprovado"), (70_000, 0, "rascunho")):
        budget = Budget.objects.create(owner=user, patient=maria, status=status, approved_at=timezone.now() if status == "aprovado" else None)
        BudgetItem.objects.create(budget=budget, description="Item", quantity=1, unit_price_cents=total)
        if paid:
            Payment.objects.create(budget=budget, amount_cents=paid, method="pix", paid_at=timezone.now(), created_by=user)
    out = today(client, auth)
    assert (out["returns"]["count"], out["returns"]["items"][0]["days_overdue"]) == (1, 10)
    assert out["pending"]["count"] == 2 and {i["code"] for i in out["pending"]["items"]} == {"sem_anamnese", "sem_termo"}
    assert [l["number"] for l in out["lots"]["expired"]] == ["VENCIDO"]
    assert [l["number"] for l in out["lots"]["expiring"]] == ["VENCENDO"]
    assert (out["open_balance"]["cents"], out["open_balance"]["budgets"]) == (60_000, 1)
    assert out["open_balance"]["items"][0] | {"budget_id": 0} == {
        "budget_id": 0, "patient_id": maria.id, "patient_name": "Maria Souza", "balance_cents": 60_000,
    }


def test_today_reading_is_audited_and_needs_login(client, auth, user):
    assert client.get("/api/today").status_code == 401
    today(client, auth)
    assert AccessLog.objects.filter(user=user, action="visualizar", resource="hoje").count() == 1


def test_today_costs_the_same_for_a_full_day(user, django_assert_num_queries):
    from django.db import connection
    from django.test.utils import CaptureQueriesContext

    def fill(n):
        for i in range(n):
            p = Patient.objects.create(owner=user, full_name=f"Paciente {i}")
            answer(p, alergias="Látex")
            make_plan(p, "botox", applied_days_ago=20, days_ago=20)
            visit(user, 0, f"{8 + i:02d}:00", patient=p)
            visit(user, 1, f"{8 + i:02d}:00", patient=p)
            budget = Budget.objects.create(owner=user, patient=p, status="aprovado", approved_at=timezone.now())
            BudgetItem.objects.create(budget=budget, description="Item", quantity=1, unit_price_cents=1000)

    fill(1)
    with CaptureQueriesContext(connection) as one:
        today_logic.today_for(user)
    fill(6)
    with django_assert_num_queries(len(one)):
        assert len(today_logic.today_for(user)["visits"]) == 7
