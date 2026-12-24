"""Visão geral de um paciente: o que a ficha e a tela Hoje mostram antes do atendimento.

Tudo é derivado do que já está guardado. O plano mostrado é o mais recente, o mesmo que o planejamento abre e de que os
termos falam (`consent.planned_kinds`); a última aplicação vem do último plano marcado como aplicado.
Paciente com dados ocultos mantém os alertas e as pendências, sem o texto livre e sem o mapa do rosto.
"""

from collections import defaultdict

from django.db.models import Count, Exists, Max, OuterRef, Subquery
from django.utils import timezone

from apps.accounts.models import User
from apps.clinical.models import Anamnesis, AnamnesisSignature, AnamnesisVersion, FacialPlan, PlanPoint, Treatment
from apps.consent.models import Signature, Term
from apps.patients.models import Patient, PatientPhoto
from apps.safety.models import AdverseEvent
from apps.scheduling.models import Appointment

from . import alerts_logic

MAP_FIELDS = ("region", "treatment", "x", "y", "amount", "unit", "point_key")


def latest_plan(field: str, **only) -> Subquery:
    """Campo do plano mais recente do paciente, para usar em `annotate` sobre Patient."""
    order = ("-applied_at", "-id") if "applied_at__isnull" in only else ("-created_at", "-id")
    return Subquery(FacialPlan.objects.filter(patient=OuterRef("pk"), **only).order_by(*order).values(field)[:1])


def map_points(plan_ids: list[int]) -> dict[int, list[dict]]:
    """Pontos com dose de cada plano, só com o que o mapa do rosto usa."""
    out = defaultdict(list)
    for row in PlanPoint.objects.filter(plan_id__in=plan_ids, amount__gt=0).order_by("id").values("plan_id", *MAP_FIELDS):
        out[row.pop("plan_id")].append(row)
    return out


def maps_for(patient_ids: list[int]) -> dict[int, dict]:
    """Mapa do rosto de cada paciente, pelo plano mais recente. Quem não tem plano ou está com dados ocultos fica de fora."""
    plans = {
        patient_id: (plan_id, photo_id)
        for patient_id, plan_id, photo_id in Patient.objects.filter(pk__in=patient_ids, anonymized_at__isnull=True)
        .annotate(plan_id=latest_plan("id"), plan_photo_id=latest_plan("photo_id"))
        .values_list("id", "plan_id", "plan_photo_id")
        if plan_id
    }
    points = map_points([plan_id for plan_id, _ in plans.values()])
    return {patient_id: {"photo_id": photo_id, "points": points.get(plan_id, [])} for patient_id, (plan_id, photo_id) in plans.items()}


def _used(plan: FacialPlan) -> list[PlanPoint]:
    return [p for p in plan.points.all() if p.amount > 0]


def _treatments(plan: FacialPlan) -> list[str]:
    used = {p.treatment for p in _used(plan)}
    return [t for t in Treatment.values if t in used]


def _anamneses(ids: list[int]) -> dict[int, tuple[str, object]]:
    """paciente -> (estado, alterada em). A assinatura que vale é a da versão atual."""
    newest = AnamnesisVersion.objects.filter(anamnesis=OuterRef("pk")).order_by("-number").values("id")[:1]
    rows = (
        Anamnesis.objects.filter(patient_id__in=ids)
        .annotate(version_id=Subquery(newest))
        .annotate(signed=Exists(AnamnesisSignature.objects.filter(version_id=OuterRef("version_id"))))
        .values_list("patient_id", "signed", "updated_at")
    )
    return {patient_id: ("assinada" if signed else "sem_assinatura", at) for patient_id, signed, at in rows}


def _next_appointments(user: User, ids: list[int], now) -> dict[int, Appointment]:
    out: dict[int, Appointment] = {}
    waiting = (Appointment.Status.SCHEDULED, Appointment.Status.CONFIRMED)
    for a in Appointment.objects.filter(owner=user, patient_id__in=ids, ends_at__gt=now, status__in=waiting).order_by("starts_at", "id"):
        out.setdefault(a.patient_id, a)
    return out


def _plan_out(plan: FacialPlan) -> dict:
    return {
        "id": plan.id, "title": plan.title, "photo_id": plan.photo_id, "created_at": plan.created_at, "applied_at": plan.applied_at,
        "totals": plan.totals(), "points": [{f: getattr(p, f) for f in MAP_FIELDS} for p in _used(plan)],
    }


def overviews_for(user: User, patients: list[Patient], now=None) -> dict[int, dict]:
    """Visão geral por paciente. Nove consultas, não importa quantos pacientes."""
    now = now or timezone.now()
    ids = [p.id for p in patients]
    alerts = alerts_logic.alerts_for(ids)
    anamneses = _anamneses(ids)
    plan_ids = {
        patient_id: (latest, applied)
        for patient_id, latest, applied in Patient.objects.filter(pk__in=ids)
        .annotate(latest_id=latest_plan("id"), applied_id=latest_plan("id", applied_at__isnull=False))
        .values_list("id", "latest_id", "applied_id")
    }
    wanted = {pk for pair in plan_ids.values() for pk in pair if pk}
    plans = {p.id: p for p in FacialPlan.objects.filter(pk__in=wanted).prefetch_related("points")}
    signed = defaultdict(set)
    for patient_id, kind in Signature.objects.filter(patient_id__in=ids, revoked_at__isnull=True).values_list("patient_id", "term__kind").distinct():
        signed[patient_id].add(kind)
    appointments = _next_appointments(user, ids, now)
    events = dict(
        AdverseEvent.objects.filter(patient_id__in=ids, outcome=AdverseEvent.Outcome.FOLLOW_UP)
        .order_by().values("patient_id").annotate(n=Count("id")).values_list("patient_id", "n")
    )
    photos = {
        patient_id: (n, last)
        for patient_id, n, last in PatientPhoto.objects.filter(patient_id__in=ids)
        .exclude(kind=PatientPhoto.Kind.LABEL)  # a etiqueta da caixa do produto não é foto do rosto
        .order_by().values("patient_id").annotate(n=Count("id"), last=Max("created_at")).values_list("patient_id", "n", "last")
    }

    out = {}
    for patient in patients:
        hidden = patient.anonymized_at is not None
        latest_id, applied_id = plan_ids[patient.id]
        plan, applied = plans.get(latest_id), plans.get(applied_id)
        needed = _treatments(plan) if plan else []
        state, changed_at = anamneses.get(patient.id, ("ausente", None))
        n_photos, last_photo_at = (0, None) if hidden else photos.get(patient.id, (0, None))
        out[patient.id] = {
            "anamnesis": state,
            "anamnesis_at": changed_at,
            "alerts": [a | ({"detail": ""} if hidden else {}) for a in alerts.get(patient.id, [])],
            "terms_missing": [Term.Kind(t).label for t in needed if t not in signed[patient.id]],
            "image_use": Term.Kind.IMAGE_USE in signed[patient.id],
            "plan": _plan_out(plan) if plan and not hidden else None,
            "last_application": {"plan_id": applied.id, "applied_at": applied.applied_at, "treatments": _treatments(applied)} if applied else None,
            "next_appointment": appointments.get(patient.id),
            "open_events": events.get(patient.id, 0),
            "photos": n_photos,
            "last_photo_at": last_photo_at,
        }
    return out
