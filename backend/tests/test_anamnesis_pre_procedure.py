import hashlib
from datetime import datetime, timezone
from importlib import import_module

import pytest
from django.apps import apps as django_apps
from django.contrib.auth import get_user_model
from django.db import connection
from django.db.migrations.executor import MigrationExecutor

from apps.clinical.models import (
    AnamnesisAnswer,
    AnamnesisQuestion,
    AnamnesisSignature,
    AnamnesisVersionAnswer,
    anamnesis_hash,
)
from tests.test_inventory_consent import signature_data

pytestmark = pytest.mark.django_db(transaction=True)

KEYS = ["queixa_principal", "expectativas", "tratamento_estetico_anterior", "o_que_melhorar", "resultado_desejado"]


@pytest.fixture
def pre():
    """As perguntas semeadas pela migration (o banco de teste é limpo entre os testes)."""
    AnamnesisQuestion.objects.all().delete()
    import_module("apps.clinical.migrations.0011_perguntas_pre_procedimento").seed(django_apps, None)
    return {q.key: q for q in AnamnesisQuestion.objects.all()}


def put(client, auth, patient, answers):
    return client.put(f"/api/patients/{patient['id']}/anamnesis", json={"answers": answers}, headers=auth)


def filled(pre, **override):
    values = {
        "queixa_principal": {"detail": "  Sulco marcado  "},
        "expectativas": {"detail": "x" * 2000},
        "tratamento_estetico_anterior": {"answer": True, "detail": "Toxina"},
        "o_que_melhorar": {"choices": ["Contorno", "Volume"]},
        "resultado_desejado": {"choices": ["Muito natural"]},
        **override,
    }
    return [{"question_id": pre[key].id, **value} for key, value in values.items()]


def test_perguntas_novas_semeadas_em_ordem(client, auth, pre):
    listed = [q for q in client.get("/api/anamnesis/questions", headers=auth).json() if q["section"] == "pre_procedimento"]
    assert [q["key"] for q in listed] == KEYS
    assert [q["kind"] for q in listed] == ["texto", "texto", "sim_nao", "escolha_multipla", "escolha_unica"]
    assert [q["text"] for q in listed] == [
        "Qual a sua queixa principal?",
        "Quais são suas expectativas em relação ao procedimento?",
        "Já realizou algum tratamento estético anteriormente?",
        "O que você gostaria de melhorar?",
        "Qual resultado você deseja?",
    ]
    assert listed[2]["detail_prompt"] == "Se sim, qual?"
    assert listed[3]["options"] == ["Volume", "Contorno", "Hidratação"]
    assert listed[4]["options"] == ["Muito natural", "Natural, mas perceptível", "Mais volumoso e definido"]
    assert [pre[key].order for key in KEYS] == [1, 2, 3, 4, 5]


def test_salva_texto_e_escolhas(client, auth, patient, pre):
    r = put(client, auth, patient, filled(pre))
    assert r.status_code == 200, r.text
    saved = {a["question_id"]: a for a in r.json()["answers"]}
    assert saved[pre["queixa_principal"].id] == {
        "question_id": pre["queixa_principal"].id, "answer": None, "detail": "Sulco marcado", "choices": []
    }
    assert len(saved[pre["expectativas"].id]["detail"]) == 2000
    # ordem das opções da pergunta, não a do clique
    assert saved[pre["o_que_melhorar"].id]["choices"] == ["Volume", "Contorno"]
    assert saved[pre["resultado_desejado"].id]["choices"] == ["Muito natural"]
    # a mesma escolha em outra ordem não cria versão
    again = put(client, auth, patient, filled(pre, o_que_melhorar={"choices": ["Volume", "Contorno"]}))
    assert again.json()["version"] == 1


def test_escolha_unica_com_duas_opcoes_422(client, auth, patient, pre):
    r = put(client, auth, patient, filled(pre, resultado_desejado={"choices": ["Muito natural", "Mais volumoso e definido"]}))
    assert r.status_code == 422
    assert r.json()["detail"] == "Opção inválida em: Qual resultado você deseja?"


@pytest.mark.parametrize("choices", [["Brilho"], ["Volume", "Volume"]])
def test_opcao_fora_da_lista_422_mensagem(client, auth, patient, pre, choices):
    r = put(client, auth, patient, filled(pre, o_que_melhorar={"choices": choices}))
    assert r.status_code == 422
    assert r.json()["detail"] == "Opção inválida em: O que você gostaria de melhorar?"


def test_resposta_vazia_nao_grava(client, auth, patient, pre):
    empty = [
        {"question_id": pre["queixa_principal"].id, "detail": "   "},
        {"question_id": pre["expectativas"].id},
        {"question_id": pre["tratamento_estetico_anterior"].id, "answer": None},
        {"question_id": pre["o_que_melhorar"].id, "choices": []},
        {"question_id": pre["resultado_desejado"].id},
    ]
    r = put(client, auth, patient, empty)
    assert r.status_code == 200, r.text
    assert r.json()["answers"] == [] and AnamnesisAnswer.objects.count() == 0 and AnamnesisVersionAnswer.objects.count() == 0


def test_pergunta_de_saude_continua_exigindo_sim_ou_nao(client, auth, patient, questions):
    r = put(client, auth, patient, [{"question_id": questions[0].id}])
    assert r.status_code == 422


def test_versao_guarda_tipo_opcoes_e_escolhas(client, auth, patient, pre):
    put(client, auth, patient, filled(pre))
    question = pre["o_que_melhorar"]
    row = AnamnesisVersionAnswer.objects.get(question=question)
    assert (row.question_kind, row.options, row.choices, row.answer) == (
        "escolha_multipla", ["Volume", "Contorno", "Hidratação"], ["Volume", "Contorno"], None
    )
    [version] = client.get(f"/api/patients/{patient['id']}/anamnesis/versions", headers=auth).json()
    out = {a["question_id"]: a for a in version["answers"]}[question.id]
    assert out["question_kind"] == "escolha_multipla" and out["choices"] == ["Volume", "Contorno"]


def test_secao_pre_procedimento_vem_antes_no_historico(client, auth, patient, pre):
    saude = AnamnesisQuestion.objects.create(key="alergias", text="Possui alergias?", order=1)
    put(client, auth, patient, [{"question_id": saude.id, "answer": False}, *filled(pre)])
    [version] = client.get(f"/api/patients/{patient['id']}/anamnesis/versions", headers=auth).json()
    assert [a["question_id"] for a in version["answers"]] == [*(pre[k].id for k in KEYS), saude.id]


def test_assinatura_de_versao_nova_inclui_respostas_novas(client, auth, patient, pre):
    put(client, auth, patient, filled(pre))
    r = client.post(
        f"/api/patients/{patient['id']}/anamnesis/signature",
        json={"signer_name": "Maria Paciente", "signature": signature_data()},
        headers=auth,
    )
    assert r.status_code == 201, r.text
    sig = AnamnesisSignature.objects.get()

    def current():
        return anamnesis_hash(
            version=sig.version, patient_id=patient["id"], declaration=sig.declaration, signer_name=sig.signer_name,
            signed_at=sig.signed_at, image=sig.image,
        )

    assert current() == sig.document_hash
    AnamnesisVersionAnswer.objects.filter(question=pre["o_que_melhorar"]).update(choices=["Hidratação"])
    assert current() != sig.document_hash


def test_hash_de_versao_antiga_assinada_nao_muda(client, auth, patient):
    """Assina no esquema anterior (0009), migra e recalcula com o código atual."""
    executor = MigrationExecutor(connection)
    latest = executor.loader.graph.leaf_nodes()
    target = [("clinical", "0009_fossa_piriforme")]
    executor.migrate(target)
    try:
        old = MigrationExecutor(connection).loader.project_state(target).apps
        model = lambda name: old.get_model("clinical", name)  # noqa: E731
        user_id = get_user_model().objects.values_list("pk", flat=True).get()
        question = model("AnamnesisQuestion").objects.create(key="antiga", text="Possui alergias?", order=1)
        anamnesis = model("Anamnesis").objects.create(patient_id=patient["id"], notes="Obs")
        signed_at = datetime(2026, 1, 2, 3, 4, 5, tzinfo=timezone.utc)
        version = model("AnamnesisVersion").objects.create(
            anamnesis=anamnesis, number=1, notes="Obs", saved_by_id=user_id, saved_at=signed_at
        )
        model("AnamnesisVersionAnswer").objects.create(
            version=version, question=question, question_text=question.text, answer=True, detail="Dipirona"
        )
        image = b"png"
        parts = [
            "anamnese", str(patient["id"]), "1", "Declaro.", "Obs", "Possui alergias?|Sim|Dipirona", "Maria",
            signed_at.isoformat(), hashlib.sha256(image).hexdigest(),
        ]
        stored = hashlib.sha256("\n".join(parts).encode()).hexdigest()
        model("AnamnesisSignature").objects.create(
            version=version, collected_by_id=user_id, signer_name="Maria", declaration="Declaro.", image=image,
            signed_at=signed_at, document_hash=stored,
        )
    finally:
        MigrationExecutor(connection).migrate(latest)

    sig = AnamnesisSignature.objects.get()
    assert sig.version.answers.get().question_kind == "sim_nao"
    assert stored == sig.document_hash == anamnesis_hash(
        version=sig.version, patient_id=patient["id"], declaration=sig.declaration, signer_name=sig.signer_name,
        signed_at=sig.signed_at, image=sig.image,
    )
