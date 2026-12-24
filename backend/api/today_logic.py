"""Tela Hoje: a fila do dia. Primeiro os atendimentos, na ordem; depois o que cabe entre um e outro (confirmar o próximo
dia, revisão da toxina, retornos vencidos, pendências graves, lotes, valores em aberto).

Tudo é derivado do que já está guardado. A revisão da toxina é um lembrete de atendimento, não recomendação clínica.
Paciente com dados ocultos entra na fila sem nome, telefone e observação.
"""

from datetime import date, datetime, time, timedelta

from django.db.models import Max
from django.utils import timezone

from apps.accounts.models import User
from apps.clinical.models import FacialPlan, Treatment
from apps.finance.models import Budget
from apps.patients.models import Patient
from apps.scheduling.models import Appointment

from . import compliance_logic, returns_logic
from .overview_logic import overviews_for

HIDDEN_NAME = "Dados ocultos"
NEXT_DAY_WITHIN = 7  # dias à frente em que se procura o próximo dia com atendimento
REVIEW_FROM, REVIEW_TO = 12, 30  # dias depois da toxina em que a revisão entra na fila
REVIEW_SEEN_AFTER = 10  # atendimento realizado a partir deste dia já conta como a revisão
TOP = 6  # itens de cada lista de trabalho; a tela própria mostra o resto


def _starts(day: date) -> datetime:
    return timezone.make_aware(datetime.combine(day, time.min))


def _age(birth: date | None, today: date) -> int | None:
    return None if birth is None else today.year - birth.year - ((today.month, today.day) < (birth.month, birth.day))


def _contact(patient: Patient) -> dict:
    hidden = patient.anonymized_at is not None
    return {"name": HIDDEN_NAME if hidden else patient.full_name, "phone": "" if hidden else patient.phone, "hidden": hidden}


def _visits(user: User, today: date) -> tuple[list[Appointment], list[Appointment]]:
    """(atendimentos de hoje, atendimentos do próximo dia com agenda), sem os cancelados."""
    ahead = list(
        Appointment.objects.filter(owner=user, starts_at__gte=_starts(today), starts_at__lt=_starts(today + timedelta(days=NEXT_DAY_WITHIN + 1)))
        .exclude(status=Appointment.Status.CANCELED)
        .select_related("patient")
        .order_by("starts_at", "id")
    )
    day_of = {a.id: timezone.localtime(a.starts_at).date() for a in ahead}
    later = min((d for d in day_of.values() if d > today), default=None)
    return [a for a in ahead if day_of[a.id] == today], [a for a in ahead if day_of[a.id] == later]


def _visit_out(a: Appointment, overviews: dict[int, dict], today: date) -> dict:
    p = a.patient
    who = _contact(p) if p else {"name": a.lead_name, "phone": a.lead_phone, "hidden": False}
    return {
        "id": a.id, "starts_at": a.starts_at, "ends_at": a.ends_at, "kind": a.kind, "status": a.status, "patient_id": a.patient_id, **who,
        "notes": "" if who["hidden"] else a.notes,
        "age": None if p is None or who["hidden"] else _age(p.birth_date, today),
        "overview": overviews.get(a.patient_id),
    }


def _reviews(user: User, today: date) -> list[dict]:
    """Quem fez toxina há 12 a 30 dias, não tem horário de hoje em diante e ainda não voltou."""
    last_toxin = dict(
        FacialPlan.objects.filter(
            patient__owner=user, patient__archived_at__isnull=True, applied_at__isnull=False,
            points__treatment=Treatment.TOXIN, points__amount__gt=0,
        ).order_by().values_list("patient_id").annotate(last=Max("applied_at"))
    )
    applied_on = {pid: timezone.localtime(at).date() for pid, at in last_toxin.items()}
    due = {pid: on for pid, on in applied_on.items() if REVIEW_FROM <= (today - on).days <= REVIEW_TO}
    for pid, starts_at, status in Appointment.objects.filter(
        owner=user, patient_id__in=list(due), starts_at__gte=_starts(today - timedelta(days=REVIEW_TO))
    ).values_list("patient_id", "starts_at", "status"):
        day = timezone.localtime(starts_at).date()
        booked = day >= today and status != Appointment.Status.CANCELED
        seen = status == Appointment.Status.DONE and pid in due and day >= due[pid] + timedelta(days=REVIEW_SEEN_AFTER)
        if booked or seen:
            due.pop(pid, None)
    patients = Patient.objects.filter(pk__in=list(due)).only("id", "full_name", "phone", "anonymized_at")
    rows = [{"patient_id": p.id, **_contact(p), "applied_at": last_toxin[p.id], "days": (today - due[p.id]).days} for p in patients]
    return sorted(rows, key=lambda r: (-r["days"], r["patient_id"]))


def _open_balance(user: User) -> dict:
    """Mesma conta de "em aberto" do Financeiro: o saldo de todos os orçamentos aprovados."""
    approved = Budget.objects.filter(owner=user, status=Budget.Status.APPROVED).select_related("patient").prefetch_related("items", "payments")
    due = sorted(((b.balance_cents, b) for b in approved if b.balance_cents > 0), key=lambda pair: (-pair[0], pair[1].id))
    return {
        "cents": sum(cents for cents, _ in due),
        "budgets": len(due),
        "items": [
            {"budget_id": b.id, "patient_id": b.patient_id, "patient_name": _contact(b.patient)["name"], "balance_cents": cents}
            for cents, b in due[:TOP]
        ],
    }


def _top(items: list[dict]) -> dict:
    return {"count": len(items), "items": items[:TOP]}


def today_for(user: User, now=None) -> dict:
    """A fila do dia, menos os lotes, que a rota junta. Número fixo de consultas, não importa o tamanho do dia."""
    now = now or timezone.now()
    today = timezone.localdate(now)
    visits, later = _visits(user, today)
    patients = {a.patient_id: a.patient for a in (*visits, *later) if a.patient_id}
    overviews = overviews_for(user, list(patients.values()), now)
    return {
        "date": today,
        "visits": [_visit_out(a, overviews, today) for a in visits],
        "next_day": {"date": timezone.localtime(later[0].starts_at).date(), "visits": [_visit_out(a, overviews, today) for a in later]} if later else None,
        "reviews": _reviews(user, today),
        "returns": _top([r for r in returns_logic.due_returns(user, today, within_days=0) if r["status"] == "vencido"]),
        "pending": _top([i for i in compliance_logic.pending_items(user, now) if i["severity"] == "alta"]),
        "open_balance": _open_balance(user),
    }
