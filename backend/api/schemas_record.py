"""Ficha completa: tudo o que o documento impresso mostra, numa resposta só."""

from datetime import date, datetime

from pydantic import BaseModel

from .schemas import ORM, Amount, AnamnesisVersionOut, PatientOut, PhotoOut, PlanTotals
from .schemas_consent import SignatureOut
from .schemas_overview import AlertOut, FaceMapOut
from .schemas_safety import AdverseEventOut


class RecordProfessionalOut(ORM):
    full_name: str
    professional_title: str
    license_number: str


class RecordPointOut(BaseModel):
    region: str
    point_key: str
    treatment: str
    technique: str
    depth: str
    amount: Amount
    unit: str
    product: str  # "" = aplicado sem lote registrado; os três campos do lote ficam vazios juntos
    anvisa_registration: str
    lot_number: str
    lot_expires_on: date | None


class RecordPlanOut(BaseModel):
    title: str
    notes: str
    at: datetime  # quando foi aplicado ou, no que ainda não foi, quando foi planejado
    totals: PlanTotals
    points: list[RecordPointOut]
    map: FaceMapOut | None  # sem mapa: dados ocultos ou aplicação que perdeu o plano


class RecordOut(BaseModel):
    issued_at: datetime
    professional: RecordProfessionalOut
    patient: PatientOut
    alerts: list[AlertOut]
    anamnesis: AnamnesisVersionOut | None  # versão atual; None = não preenchida, que não é "sem alertas"
    sessions: list[RecordPlanOut]  # aplicadas, da mais antiga para a mais nova
    planned: RecordPlanOut | None  # o plano mais recente, enquanto não foi aplicado
    consents: list[SignatureOut]
    adverse_events: list[AdverseEventOut]
    photos: list[PhotoOut]
