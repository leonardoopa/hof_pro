"""A conta só nasce de um convite, que a equipe envia a quem assinou."""
from io import StringIO

import pytest
from django.core.management import call_command

from apps.accounts.models import Invite, User

pytestmark = pytest.mark.django_db(transaction=True)

PERSON = {"full_name": "Ana Souza", "email": "ana@clinica.com", "password": "Senha-forte-123"}


def signup(client, **extra):
    return client.post("/api/auth/register", json=PERSON | extra)


@pytest.mark.parametrize("extra", [{}, {"invite": ""}, {"invite": "inventado"}])
def test_no_account_without_invite(client, extra):
    r = signup(client, **extra)
    assert r.status_code == 403 and "convite" in r.json()["detail"]
    assert not User.objects.exists()


def test_invite_creates_one_account_only(client):
    invite = Invite.objects.create(note="Dra. Ana")
    assert client.get(f"/api/auth/invites/{invite.token}").status_code == 204
    assert signup(client, invite=invite.token).status_code == 201
    invite.refresh_from_db()
    assert invite.user.email == "ana@clinica.com"

    assert client.get(f"/api/auth/invites/{invite.token}").status_code == 404
    assert signup(client, invite=invite.token, email="bruno@clinica.com").status_code == 403
    assert User.objects.count() == 1


def test_cancelled_invite_is_refused(client):
    invite = Invite.objects.create(note="Desistiu", active=False)
    assert client.get(f"/api/auth/invites/{invite.token}").status_code == 404
    assert signup(client, invite=invite.token).status_code == 403


def test_refused_signup_keeps_the_invite(client):
    invite = Invite.objects.create(note="Dra. Ana")
    assert signup(client, invite=invite.token, password="12345678").status_code == 422
    assert client.get(f"/api/auth/invites/{invite.token}").status_code == 204


def test_without_invite_nobody_learns_who_has_an_account(client):
    User.objects.create_user(email=PERSON["email"], password=PERSON["password"], full_name="Ana")
    assert signup(client).status_code == 403


def test_command_prints_the_link(settings):
    settings.CORS_ORIGINS = ["https://hof.exemplo.com"]
    out = StringIO()
    call_command("invite", "Dra. Ana", stdout=out)
    assert out.getvalue().strip() == f"https://hof.exemplo.com/cadastro?convite={Invite.objects.get(note='Dra. Ana').token}"


def test_admin_gives_the_link_and_hides_it_after_use(client, admin_client, settings):
    settings.CORS_ORIGINS = ["https://hof.exemplo.com"]
    r = admin_client.post("/admin/accounts/invite/add/", {"note": "Dra. Ana", "active": "on"}, follow=True)
    invite = Invite.objects.get()
    assert invite.link in r.content.decode()

    assert signup(client, invite=invite.token).status_code == 201
    assert invite.token not in admin_client.get("/admin/accounts/invite/").content.decode()
