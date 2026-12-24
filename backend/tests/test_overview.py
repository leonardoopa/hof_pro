"""Alertas clínicos e a visão geral da ficha (cabeçalho do paciente e tela Hoje)."""

from datetime import timedelta
from decimal import Decimal

import pytest
from django.utils import timezone

from api import alerts_logic, overview_logic
from apps.accounts.models import User
from apps.clinical.models import (
    Anamnesis,
    AnamnesisAnswer,
    AnamnesisQuestion,
    AnamnesisSignature,
    FacialPlan,
    PlanPoint,
)
from apps.consent.models import Signature, Term
from apps.patients.models import Patient, PatientPhoto
from apps.safety.models import AdverseEvent
from apps.scheduling.models import Appointment

pytestmark = pytest.mark.django_db(transaction=True)

EMPTY = {
    "anamnesis": "ausente", "anamnesis_at": None, "alerts": [], "terms_missing": [], "image_use": False, "plan": None,
    "last_application": None, "next_appointment": None, "open_events": 0, "photos": 0, "last_photo_at": None,
}


# ---- helpers ----
@pytest.fixture
def user(auth):
    return User.objects.get(email="ana@clinica.com")


@pytest.fixture
def maria(user):
    return Patient.objects.create(owner=user, full_name="Maria Souza")


def answer(patient, **answers):
    """Anamnese com respostas de sim/não; answers = {chave com _: detalhe ou None para "não"}."""
    anamnesis, _ = Anamnesis.objects.get_or_create(patient=patient)
    for i, (key, detail) in enumerate(answers.items()):
        question, _ = AnamnesisQuestion.objects.get_or_create(key=key.replace("_", "-"), defaults={"text": f"{key}?", "order": 50 - i})
        AnamnesisAnswer.objects.create(anamnesis=anamnesis, question=question, answer=detail is not None, detail=detail or "")
    anamnesis.record_version(patient.owner)
    return anamnesis


def make_plan(patient, *treatments, applied_days_ago=None, days_ago=0, amount="2"):
    plan = FacialPlan.objects.create(
        patient=patient, created_by=patient.owner, title="Plano",
        applied_at=None if applied_days_ago is None else timezone.now() - timedelta(days=applied_days_ago),
    )
    FacialPlan.objects.filter(pk=plan.pk).update(created_at=timezone.now() - timedelta(days=days_ago))
    for treatment in treatments:
        PlanPoint.objects.create(
            plan=plan, region="testa", treatment=treatment, x=0.5, y=0.36, amount=Decimal(amount), unit="U" if treatment == "botox" else "ml"
        )
    return plan


def sign_term(patient, kind, revoked=False):
    term, _ = Term.objects.get_or_create(kind=kind, version=1, defaults={"title": kind, "content": "texto"})
    return Signature.objects.create(
        patient=patient, term=term, collected_by=patient.owner, signer_name="Maria", term_title=term.title, term_content=term.content,
        image=b"png", document_hash="x" * 64, revoked_at=timezone.now() if revoked else None,
    )


def book(patient, days, status="agendado", kind="Toxina"):
    start = timezone.now() + timedelta(days=days)
    return Appointment.objects.create(
        owner=patient.owner, patient=patient, starts_at=start, ends_at=start + timedelta(minutes=30), kind=kind, status=status
    )


def overview(client, auth, patient):
    r = client.get(f"/api/patients/{patient.id}/overview", headers=auth)
    assert r.status_code == 200, r.text
    return r.json()


# ---- alertas ----
def test_alerts_come_in_reading_order_and_only_from_yes(maria):
    answer(
        maria, herpes="2 vezes por ano", medicamentos="Losartana", fumante="10 por dia", procedimentos_previos="Toxina em 2024",
        coagulacao=None, gestante_lactante="Amamentando", alergias="Dipirona",
    )
    alerts = alerts_logic.alerts_for([maria.id])[maria.id]
    assert [(a["key"], a["level"], a["detail"]) for a in alerts] == [
        ("alergias", "alergia", "Dipirona"),
        ("gestante-lactante", "atencao", "Amamentando"),
        ("medicamentos", "atencao", "Losartana"),
        ("herpes", "atencao", "2 vezes por ano"),
    ]
    assert alerts[0]["label"] == "Alergia"


def test_missing_anamnesis_is_not_the_same_as_no_alerts(maria, user):
    joana = Patient.objects.create(owner=user, full_name="Joana Lima")
    answer(maria, alergias=None)
    assert alerts_logic.alerts_for([maria.id, joana.id]) == {maria.id: []}  # sem anamnese, sem chave


# ---- visão geral ----
def test_new_patient_has_everything_empty(client, auth, maria):
    assert overview(client, auth, maria) == EMPTY


def test_overview_is_only_for_the_owner(client, auth, other_auth, maria):
    assert client.get(f"/api/patients/{maria.id}/overview", headers=other_auth).status_code == 404
    assert client.get(f"/api/patients/{maria.id}/overview").status_code == 401


def test_anamnesis_state_follows_the_current_version(client, auth, maria, user):
    anamnesis = answer(maria, alergias="Látex")
    data = overview(client, auth, maria)
    assert (data["anamnesis"], [a["label"] for a in data["alerts"]]) == ("sem_assinatura", ["Alergia"])
    assert data["anamnesis_at"] is not None
    AnamnesisSignature.objects.create(
        version=anamnesis.versions.first(), collected_by=user, signer_name="Maria", declaration="ok", image=b"png",
        signed_at=timezone.now(), document_hash="x" * 64,
    )
    assert overview(client, auth, maria)["anamnesis"] == "assinada"
    anamnesis.record_version(user)  # alterou depois de assinar: a versão nova ainda não tem assinatura
    assert overview(client, auth, maria)["anamnesis"] == "sem_assinatura"


def test_missing_terms_follow_the_latest_plan(client, auth, maria):
    make_plan(maria, "skinbooster", applied_days_ago=90, days_ago=90)  # sessão antiga não pede termo novo
    plan = make_plan(maria, "preenchimento", "botox")
    PlanPoint.objects.create(plan=plan, region="mento", treatment="outro", x=0.5, y=0.8, amount=0, unit="ml")  # sem dose não conta
    assert overview(client, auth, maria)["terms_missing"] == ["Toxina botulínica", "Preenchimento"]
    sign_term(maria, "botox")
    sign_term(maria, "preenchimento", revoked=True)
    sign_term(maria, "uso_imagem")
    data = overview(client, auth, maria)
    assert (data["terms_missing"], data["image_use"]) == (["Preenchimento"], True)


def test_plan_shown_is_the_latest_and_last_application_comes_from_the_applied_one(client, auth, maria):
    make_plan(maria, "bioestimulador", applied_days_ago=200, days_ago=200)
    applied = make_plan(maria, "botox", "preenchimento", applied_days_ago=60, days_ago=61)
    draft = make_plan(maria, "skinbooster")
    data = overview(client, auth, maria)
    assert (data["plan"]["id"], data["plan"]["applied_at"], data["plan"]["photo_id"]) == (draft.id, None, None)
    assert [(p["region"], p["treatment"], p["amount"], p["unit"]) for p in data["plan"]["points"]] == [("testa", "skinbooster", 2.0, "ml")]
    assert data["plan"]["totals"] == {"total_ml": 2.0, "total_units": 0.0, "areas": 1}
    assert (data["last_application"]["plan_id"], data["last_application"]["treatments"]) == (applied.id, ["botox", "preenchimento"])


def test_next_appointment_skips_past_and_canceled(client, auth, maria):
    book(maria, days=-3, status="realizado")
    book(maria, days=1, status="cancelado")
    book(maria, days=9)
    soon = book(maria, days=2, kind="Revisão")
    data = overview(client, auth, maria)["next_appointment"]
    assert (data["id"], data["kind"], data["status"]) == (soon.id, "Revisão", "agendado")


def test_open_events_and_face_photos_are_counted(client, auth, maria, user):
    for outcome in ("acompanhamento", "acompanhamento", "resolvido"):
        AdverseEvent.objects.create(patient=maria, kind="edema", severity="leve", onset_at=timezone.now(), outcome=outcome, created_by=user)
    for kind in ("frontal", "perfil_direito", "etiqueta"):  # etiqueta é a caixa do produto, não é rosto
        PatientPhoto.objects.create(patient=maria, image="x.jpg", kind=kind)
    data = overview(client, auth, maria)
    assert (data["open_events"], data["photos"]) == (2, 2)
    assert data["last_photo_at"] is not None


def test_hidden_patient_keeps_the_alert_but_not_the_free_text_nor_the_map(client, auth, maria):
    answer(maria, alergias="Dipirona, conta a filha Júlia")
    make_plan(maria, "botox", applied_days_ago=10)
    PatientPhoto.objects.create(patient=maria, image="x.jpg", kind="frontal")
    assert client.post(f"/api/patients/{maria.id}/anonymize", headers=auth).status_code == 200
    r = client.get(f"/api/patients/{maria.id}/overview", headers=auth)
    data = r.json()
    assert [(a["label"], a["detail"]) for a in data["alerts"]] == [("Alergia", "")]
    assert (data["plan"], data["photos"], data["last_photo_at"]) == (None, 0, None)
    assert data["terms_missing"] == ["Toxina botulínica"]  # a pendência continua visível
    assert "Júlia" not in r.text and "Maria" not in r.text


def test_overview_costs_the_same_for_one_or_many_patients(user, django_assert_num_queries):
    patients = [Patient.objects.create(owner=user, full_name=f"Paciente {i}") for i in range(6)]
    for p in patients:
        answer(p, alergias="Látex")
        make_plan(p, "botox", applied_days_ago=40, days_ago=40)
        make_plan(p, "preenchimento")
        book(p, days=3)
    with django_assert_num_queries(9):
        overview_logic.overviews_for(user, patients[:1])
    with django_assert_num_queries(9):
        rows = overview_logic.overviews_for(user, patients)
    assert set(rows) == {p.id for p in patients}


# ---- lista de pacientes ----
def test_patient_list_brings_the_map_of_the_latest_plan(client, auth, user, maria):
    make_plan(maria, "botox", applied_days_ago=50, days_ago=50)
    make_plan(maria, "preenchimento")
    hidden = Patient.objects.create(owner=user, full_name="Zilda Oculta")
    make_plan(hidden, "botox")
    client.post(f"/api/patients/{hidden.id}/anonymize", headers=auth)
    rows = {p["id"]: p for p in client.get("/api/patients", headers=auth).json()}
    assert [p["treatment"] for p in rows[maria.id]["map"]["points"]] == ["preenchimento"]
    assert rows[hidden.id]["map"] is None
    assert rows[maria.id]["plans_count"] == 2
