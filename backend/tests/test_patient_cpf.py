import base64

import pytest

from apps.audit.models import AccessLog
from apps.consent.models import Term
from apps.patients.cpf import format_cpf, is_valid_cpf, normalize_cpf
from tests.conftest import png_bytes

pytestmark = pytest.mark.django_db(transaction=True)

# CPFs gerados só para teste (dígitos verificadores válidos, de ninguém).
CPF = "52998224725"
CPF_PONTUADO = "529.982.247-25"
OUTRO_CPF = "52601815906"
AVISO_CPF_TOMADO = "O CPF deste paciente já está em outro cadastro; confira antes de preencher."


def criar(client, auth, **campos):
    return client.post("/api/patients", json={"full_name": "Paciente Teste", **campos}, headers=auth)


def test_normaliza_valida_formata():
    assert normalize_cpf(" 529.982.247-25 ") == CPF
    assert is_valid_cpf(normalize_cpf(CPF_PONTUADO))
    assert not is_valid_cpf(normalize_cpf("529.982.247-24"))
    assert not is_valid_cpf(normalize_cpf("111.111.111-11"))
    assert not is_valid_cpf("00000000000")
    assert not is_valid_cpf("5299822472")  # 10 dígitos
    assert format_cpf(CPF) == CPF_PONTUADO
    assert format_cpf("") == ""


def test_cria_com_cpf_pontuado_guarda_digitos(client, auth):
    r = criar(client, auth, cpf=CPF_PONTUADO)
    assert r.status_code == 201, r.text
    assert r.json()["cpf"] == CPF
    assert client.get(f"/api/patients/{r.json()['id']}", headers=auth).json()["cpf"] == CPF
    # sem CPF continua valendo
    sem = criar(client, auth)
    assert sem.status_code == 201 and sem.json()["cpf"] == ""


def test_cpf_invalido_422_mensagem(client, auth, patient):
    for ruim in ("529.982.247-24", "111.111.111-11", "123", "abc.def.ghi-jk"):
        r = criar(client, auth, cpf=ruim)
        assert r.status_code == 422 and r.json()["detail"] == "CPF inválido.", (ruim, r.text)
    r = client.patch(f"/api/patients/{patient['id']}", json={"cpf": "529.982.247-24"}, headers=auth)
    assert r.status_code == 422 and r.json()["detail"] == "CPF inválido."


def test_duplicado_mesma_profissional_422(client, auth):
    assert criar(client, auth, cpf=CPF_PONTUADO).status_code == 201
    r = criar(client, auth, full_name="Outra Pessoa", cpf=CPF)
    assert r.status_code == 422 and r.json()["detail"] == "Já existe um paciente com este CPF."
    # editar outro paciente para o mesmo CPF também recusa; o próprio paciente pode reenviar o dele
    outro = criar(client, auth, full_name="Terceira Pessoa").json()
    r = client.patch(f"/api/patients/{outro['id']}", json={"cpf": CPF_PONTUADO}, headers=auth)
    assert r.status_code == 422 and r.json()["detail"] == "Já existe um paciente com este CPF."
    dono = client.get("/api/patients", headers=auth).json()
    dono = next(p for p in dono if p["cpf"] == CPF)
    assert client.patch(f"/api/patients/{dono['id']}", json={"cpf": CPF}, headers=auth).status_code == 200
    # arquivado também conta
    assert client.post(f"/api/patients/{dono['id']}/archive", headers=auth).status_code == 200
    assert criar(client, auth, cpf=CPF).status_code == 422


def test_mesmo_cpf_outra_profissional_ok(client, auth, other_auth):
    assert criar(client, auth, cpf=CPF).status_code == 201
    assert criar(client, other_auth, cpf=CPF_PONTUADO).status_code == 201


def test_paciente_antigo_sem_cpf_edita_telefone(client, auth, patient):
    assert patient["cpf"] == ""
    r = client.patch(f"/api/patients/{patient['id']}", json={"phone": "11 90000-0000"}, headers=auth)
    assert r.status_code == 200, r.text
    assert r.json()["phone"] == "11 90000-0000" and r.json()["cpf"] == ""
    # incluir o CPF depois, e apagar de novo
    r = client.patch(f"/api/patients/{patient['id']}", json={"cpf": CPF_PONTUADO}, headers=auth)
    assert r.status_code == 200 and r.json()["cpf"] == CPF
    r = client.patch(f"/api/patients/{patient['id']}", json={"cpf": ""}, headers=auth)
    assert r.status_code == 200 and r.json()["cpf"] == ""


def test_busca_por_cpf_com_e_sem_pontuacao(client, auth):
    alvo = criar(client, auth, full_name="Alvo Busca", cpf=CPF).json()
    criar(client, auth, full_name="Outro Busca", cpf=OUTRO_CPF)
    for q in (CPF, CPF_PONTUADO, "529.982", "529"):
        ids = [p["id"] for p in client.get("/api/patients", params={"q": q}, headers=auth).json()]
        assert ids == [alvo["id"]], q
    # menos de 3 dígitos não busca por CPF
    assert client.get("/api/patients", params={"q": "52"}, headers=auth).json() == []
    # a busca por nome continua
    assert [p["id"] for p in client.get("/api/patients", params={"q": "Alvo"}, headers=auth).json()] == [alvo["id"]]


def test_paciente_oculto_nao_aparece_na_busca_por_cpf(client, auth):
    p = criar(client, auth, cpf=CPF).json()
    assert client.post(f"/api/patients/{p['id']}/anonymize", headers=auth).status_code == 200
    for q in (CPF, CPF_PONTUADO, "529982"):
        assert client.get("/api/patients", params={"q": q}, headers=auth).json() == [], q


def test_ocultar_limpa_e_mostrar_devolve_cpf(client, auth):
    p = criar(client, auth, cpf=CPF).json()
    oculto = client.post(f"/api/patients/{p['id']}/anonymize", headers=auth).json()
    assert oculto["cpf"] == ""
    assert client.get(f"/api/patients/{p['id']}", headers=auth).json()["cpf"] == ""
    mostrado = client.post(f"/api/patients/{p['id']}/reveal", headers=auth).json()
    assert mostrado["cpf"] == CPF and mostrado["warnings"] == []
    assert client.get(f"/api/patients/{p['id']}", headers=auth).json()["cpf"] == CPF


def test_mostrar_com_cpf_tomado_devolve_sem_cpf_e_aviso(client, auth):
    p = criar(client, auth, full_name="Primeira Pessoa", phone="11 91111-1111", cpf=CPF).json()
    assert client.post(f"/api/patients/{p['id']}/anonymize", headers=auth).status_code == 200
    # enquanto oculto, outro cadastro usa o mesmo CPF
    assert criar(client, auth, full_name="Segunda Pessoa", cpf=CPF_PONTUADO).status_code == 201
    r = client.post(f"/api/patients/{p['id']}/reveal", headers=auth)
    assert r.status_code == 200, r.text
    out = r.json()
    assert out["anonymized_at"] is None and out["full_name"] == "Primeira Pessoa" and out["phone"] == "11 91111-1111"
    assert out["cpf"] == "" and out["warnings"] == [AVISO_CPF_TOMADO]


def _assinar_uso_de_imagem(client, auth, patient_id):
    term, _ = Term.objects.get_or_create(
        kind="uso_imagem", version=1, defaults={"title": "Uso de imagem", "content": "Autorizo uso de imagem."}
    )
    sig = "data:image/png;base64," + base64.b64encode(png_bytes((300, 120), (0, 0, 0))).decode()
    r = client.post(
        f"/api/patients/{patient_id}/consents",
        json={"term_id": term.id, "signer_name": "Paciente Teste", "signature": sig},
        headers=auth,
    )
    assert r.status_code == 201, r.text
    return r.json()


def test_termo_impresso_mostra_cpf(client, auth):
    com = criar(client, auth, full_name="Com Documento", cpf=CPF).json()
    sig = _assinar_uso_de_imagem(client, auth, com["id"])
    doc = client.get(f"/api/consents/{sig['id']}/document", headers=auth).text
    assert "<dt>Paciente</dt><dd>Com Documento</dd><dt>CPF</dt><dd>529.982.247-25</dd>" in doc
    assert "Este documento é igual ao que foi assinado." in doc  # o código de verificação não depende do CPF

    sem = criar(client, auth, full_name="Sem Documento").json()
    sig = _assinar_uso_de_imagem(client, auth, sem["id"])
    doc = client.get(f"/api/consents/{sig['id']}/document", headers=auth).text
    assert "<dt>Paciente</dt><dd>Sem Documento</dd>" in doc and "CPF" not in doc


def test_auditoria_nao_grava_cpf(client, auth):
    p = criar(client, auth, cpf=CPF_PONTUADO).json()
    client.patch(f"/api/patients/{p['id']}", json={"cpf": OUTRO_CPF}, headers=auth)
    client.get("/api/patients", params={"q": OUTRO_CPF}, headers=auth)
    client.post(f"/api/patients/{p['id']}/anonymize", headers=auth)
    client.post(f"/api/patients/{p['id']}/reveal", headers=auth)
    sig = _assinar_uso_de_imagem(client, auth, p["id"])
    client.get(f"/api/consents/{sig['id']}/document", headers=auth)
    rows = list(AccessLog.objects.values())
    assert rows  # ocultar, mostrar e abrir o termo gravaram auditoria
    for row in rows:
        texto = " ".join(str(v) for v in row.values())
        for cpf in (CPF, OUTRO_CPF):
            assert cpf not in texto and format_cpf(cpf) not in texto


# ---- rodada de correções ----
def test_cpf_com_digitos_unicode_e_invalido(client, auth):
    largos = "５２９９８２２４７２５"  # dígitos de largura total: int() aceita, o CPF não
    assert normalize_cpf(largos) == ""
    assert not is_valid_cpf(largos)
    assert not is_valid_cpf("٥٢٩٩٨٢٢٤٧٢٥")  # dígitos arábicos
    for ruim in (largos, "５２９.９８２.２４７-２５"):
        r = criar(client, auth, cpf=ruim)
        assert r.status_code == 422 and r.json()["detail"] == "CPF inválido.", (ruim, r.text)


def test_patch_cpf_null_limpa(client, auth):
    p = criar(client, auth, cpf=CPF).json()
    r = client.patch(f"/api/patients/{p['id']}", json={"cpf": None}, headers=auth)
    assert r.status_code == 200, r.text
    assert r.json()["cpf"] == ""
    assert client.get(f"/api/patients/{p['id']}", headers=auth).json()["cpf"] == ""


def test_corrida_no_cadastro_vira_422(client, auth, monkeypatch):
    from api.routers import patients as rota

    # Simula dois cadastros simultâneos: a checagem prévia não vê o outro, e só a restrição do banco barra.
    monkeypatch.setattr(rota, "_cpf_taken", lambda *args, **kwargs: False)
    assert criar(client, auth, cpf=CPF).status_code == 201
    r = criar(client, auth, full_name="Outra Pessoa", cpf=CPF_PONTUADO)
    assert r.status_code == 422 and r.json()["detail"] == "Já existe um paciente com este CPF."


def test_corrida_ao_mostrar_devolve_sem_cpf_e_aviso(client, auth, monkeypatch):
    from api.routers import patients as rota

    p = criar(client, auth, full_name="Primeira Pessoa", cpf=CPF).json()
    assert client.post(f"/api/patients/{p['id']}/anonymize", headers=auth).status_code == 200
    assert criar(client, auth, full_name="Segunda Pessoa", cpf=CPF).status_code == 201
    monkeypatch.setattr(rota, "_cpf_taken", lambda *args, **kwargs: False)
    r = client.post(f"/api/patients/{p['id']}/reveal", headers=auth)
    assert r.status_code == 200, r.text
    out = r.json()
    assert out["full_name"] == "Primeira Pessoa" and out["anonymized_at"] is None
    assert out["cpf"] == "" and out["warnings"] == [AVISO_CPF_TOMADO]
    assert AccessLog.objects.filter(action=AccessLog.Action.REVEAL, resource_id=p["id"]).count() == 1


def test_erro_de_integridade_de_outra_restricao_nao_vira_mensagem_de_cpf(client, auth):
    from django.db import IntegrityError

    from api.routers import patients as rota
    from apps.patients.models import Patient

    sem_dono = Patient(owner_id=999_999, full_name="Sem Dono", cpf=CPF)  # chave estrangeira quebrada
    with pytest.raises(IntegrityError):
        rota._save_patient(sem_dono)
