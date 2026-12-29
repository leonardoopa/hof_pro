import unicodedata
from collections import Counter
from datetime import date, datetime, time, timedelta
from decimal import Decimal
from itertools import chain
from typing import NamedTuple

from django.db.models import Count, Exists, Max, OuterRef, QuerySet, Sum
from django.db.models.functions import TruncMonth
from django.utils import timezone
from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel

from apps.accounts.models import User
from apps.clinical.models import PlanPoint, Treatment
from apps.finance.models import Payment
from apps.inventory.models import Application
from apps.patients.models import Patient

from ..deps import current_user
from ..orm import orm

router = APIRouter(tags=["relatórios"])


class UsageRow(BaseModel):
    product_id: int
    product_label: str
    unit: str
    lot_id: int | None = None
    lot_number: str | None = None
    total: Decimal
    applications: int
    expires_on: date | None = None
    balance: Decimal | None = None


class UsageOut(BaseModel):
    date_from: date
    date_to: date
    by_lot: list[UsageRow]
    by_product: list[UsageRow]


class ReturnRow(BaseModel):
    patient_id: int
    full_name: str
    phone: str
    last_applied_at: datetime
    days_since: int
    treatments: list[str]


class ReturnsOut(BaseModel):
    days: int
    patients: list[ReturnRow]


def _not_anonymized(qs, prefix: str = ""):
    """Pacientes anonimizados nunca entram em relatório que expõe dados pessoais.
    Tolera o modelo ainda sem o campo (anonymized_at ou anonymized)."""
    names = {f.name for f in Patient._meta.get_fields()}
    if "anonymized_at" in names:
        return qs.filter(**{f"{prefix}anonymized_at__isnull": True})
    if "anonymized" in names:
        return qs.filter(**{f"{prefix}anonymized": False})
    return qs


def _applied(user: User) -> tuple[QuerySet[Application], QuerySet[PlanPoint]]:
    """(com lote, sem lote): tudo o que foi aplicado. Ponto sem lote não gera Application, só fica no plano aplicado,
    e quem não registra o lote atendeu do mesmo jeito. Paciente com dados ocultos fica de fora."""
    without_lot = PlanPoint.objects.filter(plan__patient__owner=user, plan__applied_at__isnull=False, amount__gt=0)
    return (
        _not_anonymized(Application.objects.filter(patient__owner=user), "patient__"),
        _not_anonymized(without_lot, "plan__patient__").filter(~Exists(Application.objects.filter(point=OuterRef("pk")))),
    )


@router.get("/reports/usage", response_model=UsageOut)
@orm
def usage(
    date_from: date | None = Query(None, alias="from"),
    date_to: date | None = Query(None, alias="to"),
    user: User = Depends(current_user),
):
    """Consumo (U/ml) por lote e por produto no período, só do dono. Padrão: últimos 30 dias."""
    today = timezone.localdate()
    date_to = date_to or today
    date_from = date_from or date_to - timedelta(days=30)
    if date_from > date_to:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "A data inicial deve ser anterior à final.")
    return _usage_out(user, date_from, date_to)


def _usage_out(user: User, date_from: date, date_to: date) -> UsageOut:
    """Consumo por lote e produto entre duas datas locais (inclusivas). Reutilizado pelo relatório mensal."""
    tz = timezone.get_current_timezone()
    start = timezone.make_aware(datetime.combine(date_from, time.min), tz)
    end = timezone.make_aware(datetime.combine(date_to + timedelta(days=1), time.min), tz)
    qs = Application.objects.filter(lot__product__owner=user, applied_at__gte=start, applied_at__lt=end)

    by_lot = [
        UsageRow(
            product_id=r["lot__product_id"], product_label=f'{r["lot__product__brand"]} {r["lot__product__name"]}',
            unit=r["unit"], lot_id=r["lot_id"], lot_number=r["lot__number"], total=r["total"], applications=r["n"],
            expires_on=r["lot__expires_on"], balance=r["lot__balance"],
        )
        for r in qs.values(
            "lot_id", "lot__number", "lot__expires_on", "lot__balance", "lot__product_id", "lot__product__brand",
            "lot__product__name", "unit",
        )
        .annotate(total=Sum("amount"), n=Count("id"))
        .order_by("lot__product__brand", "lot__product__name", "lot__number")
    ]
    by_product = [
        UsageRow(
            product_id=r["lot__product_id"], product_label=f'{r["lot__product__brand"]} {r["lot__product__name"]}',
            unit=r["unit"], total=r["total"], applications=r["n"],
        )
        for r in qs.values("lot__product_id", "lot__product__brand", "lot__product__name", "unit")
        .annotate(total=Sum("amount"), n=Count("id"))
        .order_by("lot__product__brand", "lot__product__name")
    ]
    return UsageOut(date_from=date_from, date_to=date_to, by_lot=by_lot, by_product=by_product)


@router.get("/reports/returns", response_model=ReturnsOut)
@orm
def returns(days: int = Query(90, ge=1, le=3650), user: User = Depends(current_user)):
    """Pacientes cuja última aplicação foi há mais de `days` dias (sem arquivados e sem dados ocultos)."""
    now = timezone.now()
    with_lot, without_lot = _applied(user)
    last: dict[int, datetime] = {}
    treatments: dict[int, set[str]] = {}
    for patient_id, treatment, at in chain(
        with_lot.order_by().values_list("patient_id", "treatment").annotate(Max("applied_at")),
        without_lot.order_by().values_list("plan__patient_id", "treatment").annotate(Max("plan__applied_at")),
    ):
        last[patient_id] = max(at, last.get(patient_id, at))
        treatments.setdefault(patient_id, set()).add(treatment)
    due = [patient_id for patient_id, at in last.items() if at < now - timedelta(days=days)]
    labels = dict(Treatment.choices)
    rows = [
        ReturnRow(
            patient_id=p.id, full_name=p.full_name, phone=p.phone, last_applied_at=last[p.id], days_since=(now - last[p.id]).days,
            treatments=[labels.get(k, k) for k in sorted(treatments[p.id])],
        )
        for p in Patient.objects.filter(owner=user, archived_at__isnull=True, pk__in=due)
    ]
    return ReturnsOut(days=days, patients=sorted(rows, key=lambda r: r.last_applied_at))


# ---- relatório mensal ----
class MonthPatientRow(BaseModel):
    patient_id: int
    full_name: str
    last_applied_at: datetime
    applications: int


class MonthlyOut(BaseModel):
    month: str
    patients_count: int
    new_patients_count: int
    applications_count: int
    without_lot: int  # aplicados sem lote: contam no mês, mas não aparecem em produtos e lotes
    patients: list[MonthPatientRow]
    by_product: list[UsageRow]
    by_lot: list[UsageRow]


def _first_day(month: str | None) -> date:
    """AAAA-MM -> dia 1 do mês. Sem mês, o atual."""
    if month is None:
        return timezone.localdate().replace(day=1)
    try:
        if len(month) != 7 or month[4] != "-" or not 2000 <= int(month[:4]) <= 2999:
            raise ValueError
        return date(int(month[:4]), int(month[5:]), 1)
    except ValueError:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Mês inválido. Use o formato AAAA-MM.")


def _add_months(first: date, n: int) -> date:
    index = first.year * 12 + first.month - 1 + n
    return date(index // 12, index % 12 + 1, 1)


def _starts(day: date) -> datetime:
    return timezone.make_aware(datetime.combine(day, time.min))


def _alphabetical(name: str) -> str:
    """Chave de ordem sem acento nem maiúscula: Álvaro vem antes de Bruna."""
    return unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode().casefold()


class AppliedPoint(NamedTuple):
    patient_id: int
    full_name: str
    applied_at: datetime
    region: str
    treatment: str


def _applied_points(user: User, start: datetime, end: datetime) -> tuple[list[AppliedPoint], list[AppliedPoint]]:
    """(com lote, sem lote): os pontos aplicados no período."""
    with_lot, without_lot = _applied(user)
    return (
        [
            AppliedPoint(*r)
            for r in with_lot.filter(applied_at__gte=start, applied_at__lt=end)
            .values_list("patient_id", "patient__full_name", "applied_at", "region", "treatment")
        ],
        [
            AppliedPoint(*r)
            for r in without_lot.filter(plan__applied_at__gte=start, plan__applied_at__lt=end)
            .values_list("plan__patient_id", "plan__patient__full_name", "plan__applied_at", "region", "treatment")
        ],
    )


@router.get("/reports/monthly", response_model=MonthlyOut)
@orm
def monthly(month: str | None = Query(None), user: User = Depends(current_user)):
    """Pacientes atendidos (com ou sem lote registrado) e lotes/produtos usados em um mês (AAAA-MM; padrão: o atual), só do dono."""
    first = _first_day(month)
    following = _add_months(first, 1)
    usage = _usage_out(user, first, following - timedelta(days=1))

    start, end = _starts(first), _starts(following)
    with_lot, without_lot = _applied_points(user, start, end)
    rows: dict[int, MonthPatientRow] = {}
    for p in with_lot + without_lot:
        row = rows.setdefault(
            p.patient_id, MonthPatientRow(patient_id=p.patient_id, full_name=p.full_name, last_applied_at=p.applied_at, applications=0)
        )
        row.last_applied_at = max(row.last_applied_at, p.applied_at)
        row.applications += 1
    new_count = _not_anonymized(Patient.objects.filter(owner=user, created_at__gte=start, created_at__lt=end)).count()
    return MonthlyOut(
        month=f"{first:%Y-%m}", patients_count=len(rows), new_patients_count=new_count,
        applications_count=len(with_lot) + len(without_lot), without_lot=len(without_lot),
        patients=sorted(rows.values(), key=lambda r: (_alphabetical(r.full_name), r.patient_id)),
        by_product=usage.by_product, by_lot=usage.by_lot,
    )


# ---- evolução e mapa do mês ----
class MonthPoint(BaseModel):
    month: str
    patients: int
    applications: int
    received_cents: int


class RegionRow(BaseModel):
    region: str
    treatment: str
    applications: int


class OverviewReportOut(BaseModel):
    months: list[MonthPoint]
    regions: list[RegionRow]


@router.get("/reports/overview", response_model=OverviewReportOut)
@orm
def overview(month: str | None = Query(None), months: int = Query(6, ge=1, le=24), user: User = Depends(current_user)):
    """Os últimos `months` meses até `month` (mês sem dado vem zerado) e as regiões aplicadas em `month`.
    Mesma conta do relatório mensal e do Financeiro: paciente com dados ocultos fica de fora e o estorno desconta."""
    first = _first_day(month)
    since, until = _starts(_add_months(first, 1 - months)), _starts(_add_months(first, 1))
    points = [p for part in _applied_points(user, since, until) for p in part]
    received = {
        r["m"].strftime("%Y-%m"): r["cents"]
        for r in Payment.objects.filter(budget__owner=user, paid_at__gte=since, paid_at__lt=until)
        .annotate(m=TruncMonth("paid_at")).order_by().values("m").annotate(cents=Sum("amount_cents"))
    }
    by_month: dict[str, list[AppliedPoint]] = {f"{_add_months(first, i):%Y-%m}": [] for i in range(1 - months, 1)}
    for p in points:
        by_month[f"{timezone.localtime(p.applied_at):%Y-%m}"].append(p)
    regions = Counter((p.region, p.treatment) for p in by_month[f"{first:%Y-%m}"])
    return OverviewReportOut(
        months=[
            MonthPoint(month=k, patients=len({p.patient_id for p in rows}), applications=len(rows), received_cents=received.get(k, 0))
            for k, rows in by_month.items()
        ],
        regions=[
            RegionRow(region=region, treatment=treatment, applications=n)
            for (region, treatment), n in sorted(regions.items(), key=lambda r: (-r[1], r[0]))
        ],
    )
