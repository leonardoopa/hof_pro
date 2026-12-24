"""Contadores do menu e a tela Hoje."""

from datetime import timedelta
from decimal import Decimal

import pytest
from django.utils import timezone

from apps.accounts.models import User
from apps.clinical.models import FacialPlan, PlanPoint
from apps.inventory.models import Application, Lot, Product
from apps.patients.models import Patient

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
    PlanPoint.objects.create(plan=plan, region="testa", treatment="botox", x=0.5, y=0.3, amount=Decimal("4"), unit="U")
    # aplicado sem anamnese e sem termo: duas pendências altas; sem lote: pendência média, que não entra na conta

    assert client.get("/api/nav-counts", headers=auth).json() == {"returns_overdue": 1, "pending_high": 2, "lots_alert": 2}
    assert client.get("/api/nav-counts", headers=other_auth).json() == {"returns_overdue": 0, "pending_high": 0, "lots_alert": 0}


def test_nav_counts_need_login(client):
    assert client.get("/api/nav-counts").status_code == 401
