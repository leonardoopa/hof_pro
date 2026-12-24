import io
import re

from django.conf import settings
from django.core.files.base import ContentFile
from django.db import IntegrityError, transaction
from django.db.models import Count, Q
from django.utils import timezone
from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile, status
from fastapi.responses import FileResponse
from PIL import Image, ImageOps

from apps.accounts.models import User
from apps.audit.models import AccessLog
from apps.patients.cpf import is_valid_cpf, normalize_cpf
from apps.patients.models import Patient, PatientHiddenData, PatientPhoto

from .. import overview_logic
from ..audit import log_access
from ..deps import current_user, get_patient_or_404
from ..orm import orm, run
from ..schemas import PatientIn, PatientOut, PatientPatch, PhotoOut
from ..schemas_overview import FaceMapOut, OverviewOut

router = APIRouter(tags=["pacientes"])

ALLOWED_FORMATS = {"JPEG", "PNG", "WEBP"}
MAX_SIDE = 2000

CPF_TAKEN = "Já existe um paciente com este CPF."
CPF_TAKEN_ON_REVEAL = "O CPF deste paciente já está em outro cadastro; confira antes de preencher."
CPF_CONSTRAINT = "uniq_patient_cpf_per_owner"


def _cpf_taken(user: User, cpf: str, patient_id: int | None = None) -> bool:
    return Patient.objects.filter(owner=user, cpf=cpf).exclude(pk=patient_id).exists()


def _clean_cpf(user: User, raw: str, patient_id: int | None = None) -> str:
    """Só dígitos, conferido. Vazio vale (pacientes antigos não têm). O banco garante a unicidade; esta checagem
    só dá a mensagem certa antes de tentar gravar."""
    if not raw.strip():
        return ""
    cpf = normalize_cpf(raw)
    # pontuação aceita: ponto, hífen e espaço (ASCII; dígito de outro alfabeto é inválido)
    if re.search(r"[^0-9.\-\s]", raw, re.ASCII) or not is_valid_cpf(cpf):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "CPF inválido.")
    if _cpf_taken(user, cpf, patient_id):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, CPF_TAKEN)
    return cpf


def _is_cpf_conflict(exc: IntegrityError) -> bool:
    """Só a restrição de CPF por profissional. O PostgreSQL dá o nome dela; o SQLite (testes locais) só as colunas."""
    diag = getattr(exc.__cause__, "diag", None)
    if diag is not None and getattr(diag, "constraint_name", None):
        return diag.constraint_name == CPF_CONSTRAINT
    return "patients_patient.owner_id, patients_patient.cpf" in str(exc)


def _save_patient(patient: Patient) -> bool:
    """Grava; False se outro paciente da mesma profissional ganhou o mesmo CPF no meio do caminho (dois cadastros
    ao mesmo tempo passam pela checagem prévia, e a restrição do banco barra o segundo). Outro erro sobe."""
    try:
        with transaction.atomic():
            patient.save()
    except IntegrityError as exc:
        if not _is_cpf_conflict(exc):
            raise
        return False
    return True


def _save_with_cpf(patient: Patient) -> None:
    if not _save_patient(patient):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, CPF_TAKEN)


class PatientListOut(PatientOut):
    anamnesis_done: bool
    plans_count: int
    map: FaceMapOut | None  # o plano mais recente, para o rosto pequeno da lista; oculto não tem mapa


def _list_item(p: Patient, points: dict[int, list[dict]]) -> PatientListOut:
    has_map = p.plan_id is not None and p.anonymized_at is None
    return PatientListOut.model_validate(
        {
            **PatientOut.model_validate(p).model_dump(),
            "anamnesis_done": bool(p.anamnesis_done),
            "plans_count": p.plans_count,
            "map": {"photo_id": p.plan_photo_id, "points": points.get(p.plan_id, [])} if has_map else None,
        }
    )


@router.get("/patients", response_model=list[PatientListOut])
@orm
def list_patients(q: str = "", archived: bool = False, user: User = Depends(current_user)):
    qs = (
        Patient.objects.filter(owner=user, archived_at__isnull=not archived)
        .annotate(
            anamnesis_done=Count("anamnesis", distinct=True),
            plans_count=Count("plans", distinct=True),
            plan_id=overview_logic.latest_plan("id"),
            plan_photo_id=overview_logic.latest_plan("photo_id"),
        )
    )
    if q.strip():
        term = q.strip()
        match = Q(full_name__icontains=term) | Q(phone__icontains=term) | Q(email__icontains=term)
        digits = normalize_cpf(term)
        if len(digits) >= 3:  # com ou sem pontuação; paciente oculto tem o CPF vazio e não aparece
            match |= Q(cpf__startswith=digits)
        qs = qs.filter(match)
    patients = list(qs)
    points = overview_logic.map_points([p.plan_id for p in patients if p.plan_id and p.anonymized_at is None])
    return [_list_item(p, points) for p in patients]


@router.post("/patients", response_model=PatientOut, status_code=status.HTTP_201_CREATED)
@orm
def create_patient(data: PatientIn, user: User = Depends(current_user)):
    patient = Patient(owner=user, **{**data.model_dump(), "cpf": _clean_cpf(user, data.cpf)})
    _save_with_cpf(patient)
    return patient


@router.get("/patients/{patient_id}", response_model=PatientOut)
@orm
def get_patient(patient_id: int, user: User = Depends(current_user)):
    return get_patient_or_404(user, patient_id)


@router.get("/patients/{patient_id}/overview", response_model=OverviewOut)
@orm
def patient_overview(patient_id: int, user: User = Depends(current_user)):
    """O que o cabeçalho da ficha mostra: alertas, o que falta assinar, plano atual, última aplicação e próximo horário."""
    patient = get_patient_or_404(user, patient_id)
    return overview_logic.overviews_for(user, [patient])[patient.id]


@router.patch("/patients/{patient_id}", response_model=PatientOut)
@orm
def update_patient(patient_id: int, data: PatientPatch, user: User = Depends(current_user)):
    patient = get_patient_or_404(user, patient_id)
    if patient.anonymized_at is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, "Paciente com dados ocultos: mostre os dados antes de alterar.")
    for field, value in data.model_dump(exclude_unset=True).items():
        if field == "full_name" and value is None:
            continue
        if value is None and field != "birth_date":
            value = ""
        if field == "cpf":
            value = _clean_cpf(user, value, patient.id)
        setattr(patient, field, value)
    _save_with_cpf(patient)
    return patient


@router.post("/patients/{patient_id}/archive", response_model=PatientOut)
@orm
def archive_patient(patient_id: int, request: Request, user: User = Depends(current_user)):
    """Tira o paciente da lista. Nada muda no prontuário, e `unarchive` traz de volta."""
    patient = get_patient_or_404(user, patient_id)
    if patient.archived_at is None:
        patient.archived_at = timezone.now()
        patient.save()
        log_access(user, AccessLog.Action.ARCHIVE, "paciente", patient.id, request)
    return patient


@router.post("/patients/{patient_id}/unarchive", response_model=PatientOut)
@orm
def unarchive_patient(patient_id: int, request: Request, user: User = Depends(current_user)):
    patient = get_patient_or_404(user, patient_id)
    if patient.archived_at is not None:
        patient.archived_at = None
        patient.save()
        log_access(user, AccessLog.Action.UNARCHIVE, "paciente", patient.id, request)
    return patient


@router.post("/patients/{patient_id}/anonymize", response_model=PatientOut)
@orm
def anonymize_patient(patient_id: int, request: Request, user: User = Depends(current_user)):
    """Oculta os dados pessoais e as fotos sem apagar nada: a cópia fica em PatientHiddenData e `reveal` devolve.
    Como o dado continua guardado, isto não é anonimização para a LGPD; o nome da rota ficou do comportamento antigo."""
    patient = get_patient_or_404(user, patient_id)
    if patient.anonymized_at is None:
        with transaction.atomic():
            PatientHiddenData.objects.create(
                patient=patient, hidden_by=user, full_name=patient.full_name, birth_date=patient.birth_date,
                phone=patient.phone, email=patient.email, cpf=patient.cpf, notes=patient.notes,
            )
            patient.full_name = f"Paciente com dados ocultos #{patient.id}"
            patient.birth_date = None
            patient.phone = ""
            patient.email = ""
            patient.cpf = ""
            patient.notes = ""
            patient.anonymized_at = timezone.now()
            patient.save()
            log_access(user, AccessLog.Action.ANONYMIZE, "paciente", patient.id, request)
    return patient


@router.post("/patients/{patient_id}/reveal", response_model=PatientOut)
@orm
def reveal_patient(patient_id: int, request: Request, user: User = Depends(current_user)):
    patient = get_patient_or_404(user, patient_id)
    warnings = []
    if patient.anonymized_at is not None:
        hidden = patient.hidden_data.first()
        if hidden is None:  # anonimizado quando a rota ainda apagava
            raise HTTPException(status.HTTP_409_CONFLICT, "Os dados deste paciente foram apagados por uma versão antiga do sistema.")
        with transaction.atomic():
            # Enquanto estava oculto, outro cadastro pode ter recebido o mesmo CPF: volta tudo menos o CPF.
            taken = bool(hidden.cpf) and _cpf_taken(user, hidden.cpf, patient.pk)
            patient.full_name = hidden.full_name
            patient.birth_date = hidden.birth_date
            patient.phone = hidden.phone
            patient.email = hidden.email
            patient.cpf = "" if taken else hidden.cpf
            patient.notes = hidden.notes
            patient.anonymized_at = None
            if not _save_patient(patient):  # o outro cadastro chegou depois da checagem
                taken = True
                patient.cpf = ""
                patient.save()
            log_access(user, AccessLog.Action.REVEAL, "paciente", patient.id, request)
        if taken:
            warnings.append(CPF_TAKEN_ON_REVEAL)
    return PatientOut.model_validate(patient).model_copy(update={"warnings": warnings})


# ---- fotos ----
def _normalize_image(raw: bytes) -> tuple[bytes, int, int]:
    """Valida, corrige rotação EXIF, limita o tamanho e regrava como JPEG (remove EXIF/GPS)."""
    try:
        probe = Image.open(io.BytesIO(raw))
        probe.verify()
        img = Image.open(io.BytesIO(raw))
        if img.format not in ALLOWED_FORMATS:
            raise ValueError(img.format)
        img = ImageOps.exif_transpose(img).convert("RGB")
    except Exception:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Envie uma imagem JPEG, PNG ou WebP válida.")
    img.thumbnail((MAX_SIDE, MAX_SIDE))
    out = io.BytesIO()
    img.save(out, "JPEG", quality=90)
    return out.getvalue(), img.width, img.height


def _save_photo(user: User, patient_id: int, kind: str, data: bytes) -> PatientPhoto:
    patient = get_patient_or_404(user, patient_id)
    if patient.anonymized_at is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, "Paciente com dados ocultos: mostre os dados antes de anexar fotos.")
    jpeg, width, height = _normalize_image(data)
    photo = PatientPhoto(patient=patient, kind=kind, width=width, height=height)
    photo.image.save("foto.jpg", ContentFile(jpeg), save=False)
    photo.save()
    return photo


@router.post("/patients/{patient_id}/photos", response_model=PhotoOut, status_code=status.HTTP_201_CREATED)
async def upload_photo(
    patient_id: int,
    file: UploadFile = File(...),
    kind: str = Form(PatientPhoto.Kind.FRONTAL),
    user: User = Depends(current_user),
):
    if kind not in PatientPhoto.Kind.values:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Tipo de foto inválido.")
    limit = settings.MAX_UPLOAD_MB * 1024 * 1024
    data = await file.read(limit + 1)
    if len(data) > limit:
        raise HTTPException(status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, f"Foto maior que {settings.MAX_UPLOAD_MB} MB.")
    return await run(_save_photo)(user, patient_id, kind, data)


@router.get("/patients/{patient_id}/photos", response_model=list[PhotoOut])
@orm
def list_photos(patient_id: int, user: User = Depends(current_user)):
    patient = get_patient_or_404(user, patient_id)
    return [] if patient.anonymized_at is not None else list(patient.photos.all())


def _own_photo(user: User, photo_id: int) -> PatientPhoto:
    photo = PatientPhoto.objects.filter(pk=photo_id, patient__owner=user, patient__anonymized_at__isnull=True).first()
    if photo is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Foto não encontrada.")
    return photo


@router.get("/photos/{photo_id}/file")
async def photo_file(photo_id: int, request: Request, user: User = Depends(current_user)):
    photo = await run(_own_photo)(user, photo_id)
    await run(log_access)(user, AccessLog.Action.VIEW, "foto", photo.id, request)
    return FileResponse(photo.image.path, media_type="image/jpeg", headers={"Cache-Control": "private, max-age=3600"})
