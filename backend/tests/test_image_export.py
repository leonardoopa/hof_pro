"""Arte de antes e depois: o servidor só libera com autorização de imagem válida e com nome e CRO para assinar."""

import base64

import pytest

from apps.audit.models import AccessLog
from apps.consent.models import Term

from .conftest import png_bytes

pytestmark = pytest.mark.django_db(transaction=True)

NO_PERMISSION = "O paciente não tem autorização de uso de imagem válida."
NO_LICENSE = "Preencha seu nome e o registro no CRO em Meu perfil."


@pytest.fixture
def licensed(client, auth):
    body = {"full_name": "Ana Souza", "professional_title": "Cirurgiã-Dentista", "license_number": "CRO-SP 12345"}
    assert client.patch("/api/auth/me", json=body, headers=auth).status_code == 200


@pytest.fixture
def image_term():
    Term.objects.all().delete()  # no primeiro teste da sessão, os termos semeados ainda estão no banco
    return Term.objects.create(kind=Term.Kind.IMAGE_USE, version=1, title="Uso de imagem", content="Autorizo.")


def photo(client, auth, patient, kind="frontal"):
    files = {"file": ("f.png", png_bytes(), "image/png")}
    r = client.post(f"/api/patients/{patient['id']}/photos", files=files, data={"kind": kind}, headers=auth)
    assert r.status_code == 201, r.text
    return r.json()["id"]


def authorize(client, auth, patient, term):
    signature = "data:image/png;base64," + base64.b64encode(png_bytes((300, 120), (0, 0, 0))).decode()
    body = {"term_id": term.id, "signer_name": "Maria Paciente", "signature": signature}
    r = client.post(f"/api/patients/{patient['id']}/consents", json=body, headers=auth)
    assert r.status_code == 201, r.text
    return r.json()


def export(client, auth, patient, before, after):
    body = {"before_photo_id": before, "after_photo_id": after}
    return client.post(f"/api/patients/{patient['id']}/image-exports", json=body, headers=auth)


def exports():
    return list(AccessLog.objects.filter(resource="arte_antes_depois"))


def test_returns_the_credit_and_records_who_exported(client, auth, patient, licensed, image_term):
    before, after = photo(client, auth, patient), photo(client, auth, patient)
    authorize(client, auth, patient, image_term)

    r = export(client, auth, patient, before, after)

    assert r.status_code == 201, r.text
    assert r.json() == {"credit": "Ana Souza, Cirurgiã-Dentista, CRO-SP 12345"}
    [log] = exports()
    assert (log.action, log.resource_id) == (AccessLog.Action.CREATE, patient["id"])


def test_without_image_permission_is_refused(client, auth, patient, licensed, image_term):
    before, after = photo(client, auth, patient), photo(client, auth, patient)

    r = export(client, auth, patient, before, after)

    assert (r.status_code, r.json()["detail"]) == (409, NO_PERMISSION)
    assert exports() == []


def test_permission_revoked_after_signing_is_refused(client, auth, patient, licensed, image_term):
    before, after = photo(client, auth, patient), photo(client, auth, patient)
    signed = authorize(client, auth, patient, image_term)
    assert export(client, auth, patient, before, after).status_code == 201
    assert client.post(f"/api/consents/{signed['id']}/revoke", headers=auth).status_code == 200

    r = export(client, auth, patient, before, after)

    assert (r.status_code, r.json()["detail"]) == (409, NO_PERMISSION)
    assert len(exports()) == 1


def test_without_license_number_is_refused(client, auth, patient, image_term):
    before, after = photo(client, auth, patient), photo(client, auth, patient)
    authorize(client, auth, patient, image_term)

    r = export(client, auth, patient, before, after)

    assert (r.status_code, r.json()["detail"]) == (409, NO_LICENSE)
    assert exports() == []


def test_credit_works_without_a_title(client, auth, patient, licensed, image_term):
    body = {"full_name": "Ana Souza", "professional_title": "", "license_number": "CRO-SP 12345"}
    client.patch("/api/auth/me", json=body, headers=auth)
    before, after = photo(client, auth, patient), photo(client, auth, patient)
    authorize(client, auth, patient, image_term)

    assert export(client, auth, patient, before, after).json() == {"credit": "Ana Souza, CRO-SP 12345"}


def test_only_face_photos_of_this_patient(client, auth, other_auth, patient, licensed, image_term):
    other = client.post("/api/patients", json={"full_name": "Outra Paciente"}, headers=auth).json()
    mine, hers = photo(client, auth, patient), photo(client, auth, other)
    label = photo(client, auth, patient, "etiqueta")
    authorize(client, auth, patient, image_term)

    assert export(client, auth, patient, mine, hers).status_code == 404
    assert export(client, auth, patient, hers, mine).status_code == 404
    assert export(client, auth, patient, mine, label).status_code == 404
    assert export(client, other_auth, patient, mine, mine).status_code == 404
    assert export(client, auth, patient, mine, mine).status_code == 422  # antes e depois são duas fotos
    assert exports() == []


def test_hidden_patient_has_no_photos_to_export(client, auth, patient, licensed, image_term):
    before, after = photo(client, auth, patient), photo(client, auth, patient)
    authorize(client, auth, patient, image_term)
    client.post(f"/api/patients/{patient['id']}/anonymize", headers=auth)

    assert export(client, auth, patient, before, after).status_code == 404
    assert exports() == []
    client.post(f"/api/patients/{patient['id']}/reveal", headers=auth)
    assert export(client, auth, patient, before, after).status_code == 201


def test_needs_login(client, patient):
    body = {"before_photo_id": 1, "after_photo_id": 2}
    assert client.post(f"/api/patients/{patient['id']}/image-exports", json=body).status_code == 401
