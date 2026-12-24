"""Meu perfil: nome, título e CRO da profissional, que saem nos documentos e na arte de antes e depois."""

import pytest

from apps.audit.models import AccessLog

pytestmark = pytest.mark.django_db(transaction=True)

PROFILE = {"full_name": "Ana Prado Lima", "professional_title": "Cirurgiã-Dentista", "license_number": "CRO-SP 12345"}


def save(client, auth, **changes):
    return client.patch("/api/auth/me", json=PROFILE | changes, headers=auth)


def test_updates_name_title_and_license(client, auth):
    r = save(client, auth)

    assert r.status_code == 200, r.text
    me = client.get("/api/auth/me", headers=auth).json()
    assert {k: me[k] for k in PROFILE} == PROFILE


def test_trims_spaces_and_accepts_empty_title_and_license(client, auth):
    r = save(client, auth, full_name="  Ana Prado  ", professional_title=" ", license_number="")

    assert r.status_code == 200, r.text
    assert (r.json()["full_name"], r.json()["professional_title"], r.json()["license_number"]) == ("Ana Prado", "", "")


@pytest.mark.parametrize("name", ["", "A", "   A   "])
def test_name_needs_at_least_two_letters(client, auth, name):
    before = client.get("/api/auth/me", headers=auth).json()

    assert save(client, auth, full_name=name).status_code == 422
    assert client.get("/api/auth/me", headers=auth).json() == before


def test_email_is_the_login_and_does_not_change_here(client, auth):
    before = client.get("/api/auth/me", headers=auth).json()

    assert save(client, auth, email="outra@clinica.com").status_code == 422
    assert client.get("/api/auth/me", headers=auth).json() == before


def test_needs_login_and_touches_only_the_own_account(client, auth, other_auth):
    other = client.get("/api/auth/me", headers=other_auth).json()

    assert client.patch("/api/auth/me", json=PROFILE).status_code == 401
    assert save(client, auth).status_code == 200
    assert client.get("/api/auth/me", headers=other_auth).json() == other


def test_change_is_in_the_audit_trail(client, auth):
    save(client, auth)

    log = AccessLog.objects.get(resource="perfil")
    assert log.action == AccessLog.Action.UPDATE
