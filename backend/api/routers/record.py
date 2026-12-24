"""Ficha completa do paciente, para imprimir ou entregar: anamnese, sessões com mapa, lotes, termos e intercorrências.

Só leitura e nada de novo guardado. Com os dados ocultos ficam a anamnese, os termos assinados e a rastreabilidade (o que
"Ocultar dados" promete manter); saem o nome de quem assinou, o texto livre, as fotos e o mapa do rosto.
"""

from collections import defaultdict
from decimal import Decimal

from django.utils import timezone
from fastapi import APIRouter, Depends, Request

from apps.accounts.models import User
from apps.audit.models import AccessLog
from apps.clinical.models import FacialPlan
from apps.inventory.models import Application, Lot
from apps.patients.models import Patient, PatientPhoto

from .. import alerts_logic, overview_logic
from ..audit import log_access
from ..deps import current_user, get_patient_or_404
from ..orm import orm
from ..schemas_record import RecordOut
from .anamnesis import versions_out
from .consent import _sig_out
from .safety import _out as event_out

router = APIRouter(tags=["ficha completa"])

COPIED = ("region", "point_key", "treatment", "technique", "depth", "amount", "unit")  # iguais no ponto e na baixa


def _point(source, lot: Lot | None) -> dict:
    product = lot.product if lot else None
    return {f: getattr(source, f) for f in COPIED} | {
        "product": f"{product.brand} {product.name}" if product else "",
        "anvisa_registration": product.anvisa_registration if product else "",
        "lot_number": lot.number if lot else "",
        "lot_expires_on": lot.expires_on if lot else None,
    }


def _plan(plan: FacialPlan, hidden: bool) -> dict:
    used = [p for p in plan.points.all() if p.amount > 0]
    drawn = {"photo_id": plan.photo_id, "points": [{f: getattr(p, f) for f in overview_logic.MAP_FIELDS} for p in used]}
    return {
        "title": "" if hidden else plan.title,
        "notes": "" if hidden else plan.notes,
        "at": plan.applied_at or plan.created_at,
        "totals": plan.totals(),
        "points": [_point(p, p.lot) for p in used],
        "map": None if hidden else drawn,
    }


def _loose_sessions(patient: Patient) -> list[dict]:
    """Baixas que perderam o plano, uma sessão por dia: sem mapa, mas com produto e lote."""
    days: dict[object, list[Application]] = defaultdict(list)
    for a in patient.applications.filter(plan__isnull=True).select_related("lot__product").order_by("applied_at", "id"):
        days[timezone.localdate(a.applied_at)].append(a)
    return [
        {
            "title": "", "notes": "", "at": rows[0].applied_at, "map": None,
            "totals": {
                "total_ml": sum((a.amount for a in rows if a.unit != "U"), Decimal(0)),
                "total_units": sum((a.amount for a in rows if a.unit == "U"), Decimal(0)),
                "areas": len({a.region for a in rows}),
            },
            "points": [_point(a, a.lot) for a in rows],
        }
        for rows in days.values()
    ]


def record_of(user: User, patient: Patient) -> dict:
    hidden = patient.anonymized_at is not None
    plans = list(patient.plans.order_by("-created_at", "-id").prefetch_related("points__lot__product"))
    latest = plans[0] if plans else None
    sessions = [_plan(p, hidden) for p in plans if p.applied_at] + _loose_sessions(patient)

    [anamnesis] = versions_out(patient, limit=1) or [None]
    consents = [_sig_out(s) for s in patient.signatures.select_related("term").defer("image")]
    events = [event_out(e) for e in patient.adverse_events.select_related("lot__product", "hyaluronidase_lot__product")]
    alerts = alerts_logic.alerts_for([patient.id]).get(patient.id, [])
    if hidden:
        alerts = [a | {"detail": ""} for a in alerts]
        consents = [s.model_copy(update={"signer_name": ""}) for s in consents]
        events = [e.model_copy(update={"description": "", "conduct": ""}) for e in events]
        if anamnesis and anamnesis.signature:
            anamnesis.signature.signer_name = ""

    return {
        "issued_at": timezone.now(),
        "professional": user,
        "patient": patient,
        "alerts": alerts,
        "anamnesis": anamnesis,
        "sessions": sorted(sessions, key=lambda s: s["at"]),
        "planned": _plan(latest, hidden) if latest and not latest.applied_at and not hidden else None,
        "consents": consents,
        "adverse_events": events,
        # A etiqueta da caixa do produto não é foto do rosto.
        "photos": [] if hidden else list(patient.photos.exclude(kind=PatientPhoto.Kind.LABEL)),
    }


@router.get("/patients/{patient_id}/record", response_model=RecordOut)
@orm
def patient_record(patient_id: int, request: Request, user: User = Depends(current_user)):
    patient = get_patient_or_404(user, patient_id)
    out = record_of(user, patient)
    log_access(user, AccessLog.Action.VIEW, "ficha_completa", patient.id, request)
    return out
