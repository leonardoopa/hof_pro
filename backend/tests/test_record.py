"""Ficha completa: o que a profissional imprime ou entrega ao paciente, numa resposta só."""

from datetime import timedelta
from decimal import Decimal

import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext
from django.utils import timezone

from api.routers import record
from apps.accounts.models import User
from apps.clinical.models import AnamnesisSignature, FacialPlan, PlanPoint
from apps.patients.models import Patient, PatientPhoto
from apps.safety.models import AdverseEvent

from .conftest import png_bytes
from .test_overview import answer, make_plan, sign_term
from .test_today import apply, make_lot

pytestmark = pytest.mark.django_db(transaction=True)


# ---- helpers ----
@pytest.fixture
def user(auth):
    User.objects.filter(email="ana@clinica.com").update(license_number="CRO-SP 12345")
    return User.objects.get(email="ana@clinica.com")


@pytest.fixture
def maria(user):
    return Patient.objects.create(owner=user, full_name="Maria Souza", phone="11999990000", birth_date="1990-01-02", cpf="52998224725")


def session(patient, days_ago, *points, title="Sessão", notes=""):
    """Plano já aplicado; cada ponto é (região, tratamento, quantidade, lote ou None)."""
    at = timezone.now() - timedelta(days=days_ago)
    plan = FacialPlan.objects.create(patient=patient, created_by=patient.owner, title=title, notes=notes, applied_at=at)
    FacialPlan.objects.filter(pk=plan.pk).update(created_at=at)
    for region, treatment, amount, lot in points:
        PlanPoint.objects.create(
            plan=plan, region=region, treatment=treatment, x=0.5, y=0.36, amount=Decimal(amount), unit="U" if treatment == "botox" else "ml",
            technique="bolus", depth="intramuscular", point_key="procero" if region == "glabela" else "", lot=lot,
        )
    return plan


def get(client, auth, patient):
    r = client.get(f"/api/patients/{patient.id}/record", headers=auth)
    assert r.status_code == 200, r.text
    return r.json()


# ---- conteúdo ----
def test_empty_record_says_what_does_not_exist(client, auth, maria):
    out = get(client, auth, maria)
    assert out["professional"] == {"full_name": "Ana Souza", "professional_title": "Dentista", "license_number": "CRO-SP 12345"}
    assert (out["patient"]["full_name"], out["patient"]["cpf"], out["patient"]["phone"]) == ("Maria Souza", "52998224725", "11999990000")
    assert out["issued_at"]
    # Sem anamnese não é o mesmo que sem alertas: a tela precisa saber a diferença.
    assert out["anamnesis"] is None and out["alerts"] == []
    assert [out[key] for key in ("sessions", "consents", "adverse_events", "photos")] == [[], [], [], []]
    assert out["planned"] is None


def test_record_brings_the_current_anamnesis_and_its_alerts(client, auth, maria):
    answer(maria, alergias="Dipirona", fumante=None)
    anamnesis = maria.anamnesis
    anamnesis.notes = "Prefere manhã"
    anamnesis.save()
    anamnesis.record_version(maria.owner)
    out = get(client, auth, maria)
    assert out["anamnesis"]["number"] == 2 and out["anamnesis"]["notes"] == "Prefere manhã"
    assert out["anamnesis"]["saved_by"] and out["anamnesis"]["signature"] is None
    answers = {a["question_text"]: (a["answer"], a["detail"]) for a in out["anamnesis"]["answers"]}
    assert answers == {"alergias?": (True, "Dipirona"), "fumante?": (False, "")}
    assert [(a["label"], a["detail"]) for a in out["alerts"]] == [("Alergia", "Dipirona")]


def test_sessions_come_in_date_order_with_product_and_lot_of_each_point(client, auth, user, maria):
    toxin = make_lot(user, days=90, kind="toxina", number="TX9")
    session(maria, 10, ("glabela", "botox", "4", toxin), ("testa", "botox", "0", None), title="Retoque")
    session(maria, 40, ("malar", "preenchimento", "0.80", None), title="Malar", notes="Cânula 25G")
    out = get(client, auth, maria)

    assert [s["title"] for s in out["sessions"]] == ["Malar", "Retoque"]
    first, second = out["sessions"]
    assert first["notes"] == "Cânula 25G" and first["totals"] == {"total_ml": 0.8, "total_units": 0, "areas": 1}
    # Ponto aplicado sem lote continua na ficha, e a falta aparece.
    assert first["points"] == [
        {
            "region": "malar", "point_key": "", "treatment": "preenchimento", "technique": "bolus", "depth": "intramuscular", "amount": 0.8,
            "unit": "ml", "product": "", "anvisa_registration": "", "lot_number": "", "lot_expires_on": None,
        }
    ]
    [point] = second["points"]  # ponto sem dose não foi aplicado
    assert (point["region"], point["point_key"], point["amount"], point["unit"]) == ("glabela", "procero", 4, "U")
    assert (point["product"], point["lot_number"], point["lot_expires_on"]) == ("Marca Produto toxina", "TX9", toxin.expires_on.isoformat())
    assert [(p["x"], p["y"], p["treatment"]) for p in second["map"]["points"]] == [(0.5, 0.36, "botox")]


def test_application_that_lost_its_plan_stays_in_the_record(client, auth, user, maria):
    lot = make_lot(user, days=90, number="AV1")
    apply(maria, lot, days_ago=100)
    apply(maria, lot, days_ago=100)
    apply(maria, lot, days_ago=70)
    session(maria, 80, ("malar", "preenchimento", "1", None), title="Com plano")
    out = get(client, auth, maria)
    assert [(s["title"], len(s["points"]), s["map"] is None) for s in out["sessions"]] == [
        ("", 2, True), ("Com plano", 1, False), ("", 1, True),
    ]
    assert out["sessions"][0]["totals"] == {"total_ml": 0, "total_units": 20, "areas": 1}
    assert out["sessions"][0]["points"][0]["lot_number"] == "AV1"


def test_planned_is_the_latest_plan_and_only_while_it_was_not_applied(client, auth, maria):
    make_plan(maria, "botox", days_ago=5)
    make_plan(maria, "preenchimento", days_ago=1)
    out = get(client, auth, maria)
    assert [p["treatment"] for p in out["planned"]["points"]] == ["preenchimento"]
    assert out["planned"]["map"]["points"] and out["sessions"] == []

    session(maria, 0, ("malar", "preenchimento", "1", None))
    out = get(client, auth, maria)
    assert out["planned"] is None and len(out["sessions"]) == 1


def test_record_lists_terms_events_and_face_photos(client, auth, maria):
    sign_term(maria, "botox")
    sign_term(maria, "uso_imagem", revoked=True)
    AdverseEvent.objects.create(
        patient=maria, kind="hematoma", severity="leve", onset_at=timezone.now(), description="Malar direito", conduct="Gelo", created_by=maria.owner
    )
    for kind in ("frontal", "etiqueta"):
        r = client.post(
            f"/api/patients/{maria.id}/photos", files={"file": ("a.png", png_bytes(), "image/png")}, data={"kind": kind}, headers=auth
        )
        assert r.status_code == 201, r.text
    out = get(client, auth, maria)
    assert {(s["kind"], s["revoked_at"] is None) for s in out["consents"]} == {("botox", True), ("uso_imagem", False)}
    assert all(s["signer_name"] == "Maria" and s["document_hash"] for s in out["consents"])
    assert [(e["kind_label"], e["description"], e["conduct"]) for e in out["adverse_events"]] == [("Hematoma", "Malar direito", "Gelo")]
    assert [p["kind"] for p in out["photos"]] == ["frontal"]


# ---- dados ocultos ----
def test_hidden_patient_leaves_no_name_contact_free_text_photo_or_map(client, auth, user, maria):
    anamnesis = answer(maria, alergias="Dipirona")
    AnamnesisSignature.objects.create(
        version=anamnesis.versions.first(), collected_by=user, signer_name="Maria Souza", declaration="d", image=b"png",
        signed_at=timezone.now(), document_hash="y" * 64,
    )
    lot = make_lot(user, days=90, number="OC1")
    session(maria, 20, ("glabela", "botox", "4", lot), title="Plano da Maria Souza", notes="Maria Souza pediu suave")
    make_plan(maria, "preenchimento")
    sign_term(maria, "botox")
    AdverseEvent.objects.create(
        patient=maria, kind="hematoma", severity="leve", onset_at=timezone.now(), description="Maria Souza ligou", conduct="Orientei Maria Souza",
        created_by=user,
    )
    client.post(f"/api/patients/{maria.id}/photos", files={"file": ("a.png", png_bytes(), "image/png")}, headers=auth)
    assert PatientPhoto.objects.filter(patient=maria).count() == 1
    client.post(f"/api/patients/{maria.id}/anonymize", headers=auth)

    r = client.get(f"/api/patients/{maria.id}/record", headers=auth)
    out = r.json()
    assert out["patient"]["full_name"].startswith("Paciente com dados ocultos") and out["patient"]["anonymized_at"]
    for secret in ("Maria", "11999990000", "52998224725", "1990-01-02"):
        assert secret not in r.text
    assert out["photos"] == [] and out["planned"] is None
    [one] = out["sessions"]
    assert (one["title"], one["notes"], one["map"]) == ("", "", None)
    # O que "Ocultar dados" promete manter: anamnese, termos assinados e rastreabilidade.
    assert one["points"][0]["lot_number"] == "OC1"
    assert out["anamnesis"]["answers"][0]["detail"] == "Dipirona" and out["anamnesis"]["signature"]["document_hash"] == "y" * 64
    assert out["alerts"][0]["detail"] == "" and out["alerts"][0]["label"] == "Alergia"
    assert [(s["kind"], s["signer_name"]) for s in out["consents"]] == [("botox", "")]
    assert [(e["kind_label"], e["description"], e["conduct"]) for e in out["adverse_events"]] == [("Hematoma", "", "")]


# ---- acesso ----
def test_record_is_only_for_the_owner_and_leaves_one_audit_line(client, auth, other_auth, maria):
    url = f"/api/patients/{maria.id}/record"
    assert client.get(url).status_code == 401
    assert client.get(url, headers=other_auth).status_code == 404
    assert client.get("/api/patients/999999/record", headers=auth).status_code == 404
    get(client, auth, maria)
    lines = [(l["action"], l["resource"], l["resource_id"]) for l in client.get("/api/audit", headers=auth).json()]
    assert lines == [("visualizar", "ficha_completa", maria.id)]


def test_record_costs_the_same_for_one_or_many_sessions(user, maria):
    lot = make_lot(user, days=90)
    session(maria, 90, ("glabela", "botox", "4", lot))
    sign_term(maria, "botox")

    def queries():
        with CaptureQueriesContext(connection) as ctx:
            record.record_of(user, maria)
        return len(ctx)

    one = queries()
    for i in range(5):
        session(maria, 80 - i, ("glabela", "botox", "4", lot), ("malar", "preenchimento", "1", None))
        AdverseEvent.objects.create(patient=maria, kind="hematoma", severity="leve", onset_at=timezone.now(), lot=lot, created_by=user)
    assert queries() == one
