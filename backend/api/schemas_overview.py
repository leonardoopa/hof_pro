from datetime import datetime
from typing import Literal

from .schemas import ORM, Amount, PlanTotals


class AlertOut(ORM):
    key: str
    label: str
    detail: str
    level: Literal["alergia", "atencao"]


class MapPointOut(ORM):
    """O que o desenho do rosto precisa de um ponto do plano."""

    region: str
    treatment: str
    x: float
    y: float
    amount: Amount
    unit: str
    point_key: str


class FaceMapOut(ORM):
    photo_id: int | None  # preenchido em plano antigo, feito sobre a foto: a tela leva cada ponto ao rosto de referência
    points: list[MapPointOut]


class OverviewPlanOut(FaceMapOut):
    id: int
    title: str
    created_at: datetime
    applied_at: datetime | None
    totals: PlanTotals


class LastApplicationOut(ORM):
    plan_id: int
    applied_at: datetime
    treatments: list[str]


class NextAppointmentOut(ORM):
    id: int
    starts_at: datetime
    ends_at: datetime
    kind: str
    status: str


class OverviewOut(ORM):
    anamnesis: Literal["ausente", "sem_assinatura", "assinada"]
    anamnesis_at: datetime | None
    alerts: list[AlertOut]
    terms_missing: list[str]
    image_use: bool  # autorização de uso de imagem assinada e não revogada
    plan: OverviewPlanOut | None
    last_application: LastApplicationOut | None
    next_appointment: NextAppointmentOut | None
    open_events: int
    photos: int
    last_photo_at: datetime | None
