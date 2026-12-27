from datetime import date, datetime
from decimal import Decimal
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, PlainSerializer, StringConstraints

# Decimal no banco; número JSON na resposta.
Amount = Annotated[Decimal, PlainSerializer(float, return_type=float, when_used="json")]

RegionKey = Literal[
    "testa", "temporas", "olheiras", "malar", "nasolabial", "mandibula", "mento", "boca",
    "glabela", "periorbital", "nariz", "zigomatico", "submalar", "gengival",
    "marionete", "dao", "prejowl", "masseter", "platisma", "fossa_piriforme",
]
TreatmentKey = Literal["botox", "preenchimento", "bioestimulador", "skinbooster", "outro"]
TechniqueKey = Literal["bolus", "retroinjecao", "leque", "canula", "microgotas", "papula", "outra", ""]
DepthKey = Literal["intradermico", "subdermico", "subcutaneo", "supraperiosteal", "intramuscular", ""]


class ORM(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# ---- auth ----
class RegisterIn(BaseModel):
    full_name: str = Field(min_length=2, max_length=150)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    professional_title: str = Field(default="", max_length=80)
    license_number: str = Field(default="", max_length=40)
    invite: str = Field(default="", max_length=64)


class LoginIn(BaseModel):
    email: EmailStr
    password: str = Field(max_length=128)


class UserOut(ORM):
    id: int
    email: str
    full_name: str
    professional_title: str
    license_number: str


class ProfessionalOut(ORM):
    """Quem assina os documentos do paciente."""

    full_name: str
    professional_title: str
    license_number: str


class ProfileIn(BaseModel):
    """O e-mail é o login e não muda por aqui: mandar outro campo é erro, não é ignorado."""

    model_config = ConfigDict(extra="forbid")

    full_name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=150)]
    professional_title: Annotated[str, StringConstraints(strip_whitespace=True, max_length=80)] = ""
    license_number: Annotated[str, StringConstraints(strip_whitespace=True, max_length=40)] = ""


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


# ---- pacientes ----
class PatientIn(BaseModel):
    full_name: str = Field(min_length=2, max_length=150)
    birth_date: date | None = None
    phone: str = Field(default="", max_length=30)
    email: EmailStr | Literal[""] = ""
    cpf: str = Field(default="", max_length=20)  # com ou sem pontuação; a rota normaliza e confere
    notes: str = ""


class PatientPatch(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=150)
    birth_date: date | None = None
    phone: str | None = Field(default=None, max_length=30)
    email: EmailStr | Literal[""] | None = None
    cpf: str | None = Field(default=None, max_length=20)  # null limpa, como nos outros campos
    notes: str | None = None


class PatientOut(ORM):
    id: int
    full_name: str
    birth_date: date | None
    phone: str
    email: str
    cpf: str  # só dígitos; o front formata
    notes: str
    anonymized_at: datetime | None = None
    archived_at: datetime | None = None
    created_at: datetime
    warnings: list[str] = []


class PhotoOut(ORM):
    id: int
    kind: str
    width: int
    height: int
    created_at: datetime


# ---- anamnese ----
class QuestionOut(ORM):
    id: int
    key: str
    text: str
    detail_prompt: str
    kind: str
    options: list[str]
    section: str


class AnswerIn(BaseModel):
    question_id: int
    answer: bool | None = None
    detail: str = Field(default="", max_length=2000)
    choices: list[str] = []


class AnamnesisIn(BaseModel):
    answers: list[AnswerIn]
    notes: str = ""


class AnswerOut(ORM):
    question_id: int
    answer: bool | None
    detail: str
    choices: list[str]


class AnamnesisSignatureOut(BaseModel):
    id: int
    version: int
    signer_name: str
    signed_at: datetime
    document_hash: str


class AnamnesisSignIn(BaseModel):
    signer_name: str = Field(min_length=2, max_length=150)
    # PNG do canvas, como data URL ("data:image/png;base64,...") ou base64 puro.
    signature: str = Field(min_length=20, max_length=600_000)


class AnamnesisOut(BaseModel):
    answers: list[AnswerOut]
    notes: str
    updated_at: datetime | None
    version: int | None
    signature: AnamnesisSignatureOut | None = None  # da versão atual; versão nova começa sem assinatura
    declaration: str = ""


class VersionAnswerOut(ORM):
    question_id: int
    question_text: str
    question_kind: str
    answer: bool | None
    detail: str
    choices: list[str]


class AnamnesisVersionOut(BaseModel):
    number: int
    notes: str
    saved_by: str
    saved_at: datetime
    answers: list[VersionAnswerOut]
    signature: AnamnesisSignatureOut | None = None


# ---- planejamento ----
class PointIn(BaseModel):
    region: RegionKey
    treatment: TreatmentKey
    x: float = Field(ge=0, le=1)
    y: float = Field(ge=0, le=1)
    amount: Decimal = Field(default=Decimal("0"), ge=0, le=200, max_digits=6, decimal_places=2)
    # Opcionais: planos antigos e clientes antigos continuam válidos.
    technique: TechniqueKey = ""
    depth: DepthKey = ""
    lot_id: int | None = None
    point_key: str = Field(default="", max_length=40, pattern=r"^[a-z0-9_]*$")


class PlanIn(BaseModel):
    photo_id: int | None = None
    title: str = Field(default="", max_length=120)
    notes: str = ""
    points: list[PointIn] = Field(default_factory=list, max_length=200)


class PointOut(ORM):
    id: int
    region: str
    treatment: str
    x: float
    y: float
    amount: Amount
    unit: str
    technique: str
    depth: str
    lot_id: int | None
    point_key: str


class PlanTotals(BaseModel):
    total_ml: Amount
    total_units: Amount
    areas: int


class PlanOut(BaseModel):
    id: int
    patient_id: int
    photo_id: int | None
    title: str
    notes: str
    created_at: datetime
    updated_at: datetime
    applied_at: datetime | None = None
    totals: PlanTotals
    points: list[PointOut]


class MapPointOut(ORM):
    """O que o desenho do rosto precisa de um ponto do plano."""

    region: str
    treatment: str
    x: float
    y: float
    amount: Amount
    unit: str
    point_key: str


class PlanSummaryOut(BaseModel):
    id: int
    title: str
    photo_id: int | None
    created_at: datetime
    applied_at: datetime | None = None
    totals: PlanTotals
    points: list[MapPointOut]  # só os com dose; vazio com os dados do paciente ocultos
