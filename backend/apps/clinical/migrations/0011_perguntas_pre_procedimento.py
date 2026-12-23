from django.db import migrations

# (key, pergunta, tipo, opções, texto do campo "se sim")
QUESTIONS = [
    ("queixa_principal", "Qual a sua queixa principal?", "texto", [], ""),
    ("expectativas", "Quais são suas expectativas em relação ao procedimento?", "texto", [], ""),
    ("tratamento_estetico_anterior", "Já realizou algum tratamento estético anteriormente?", "sim_nao", [], "Se sim, qual?"),
    ("o_que_melhorar", "O que você gostaria de melhorar?", "escolha_multipla", ["Volume", "Contorno", "Hidratação"], ""),
    (
        "resultado_desejado",
        "Qual resultado você deseja?",
        "escolha_unica",
        ["Muito natural", "Natural, mas perceptível", "Mais volumoso e definido"],
        "",
    ),
]


def seed(apps, schema_editor):
    Question = apps.get_model("clinical", "AnamnesisQuestion")
    for order, (key, text, kind, options, prompt) in enumerate(QUESTIONS, start=1):
        Question.objects.update_or_create(
            key=key,
            defaults={
                "text": text,
                "kind": kind,
                "options": options,
                "detail_prompt": prompt,
                "order": order,
                "section": "pre_procedimento",
            },
        )


def unseed(apps, schema_editor):
    # Pergunta já respondida fica (só sai do formulário): resposta de paciente não se apaga.
    Question = apps.get_model("clinical", "AnamnesisQuestion")
    Answer = apps.get_model("clinical", "AnamnesisAnswer")
    VersionAnswer = apps.get_model("clinical", "AnamnesisVersionAnswer")
    seeded = Question.objects.filter(key__in=[q[0] for q in QUESTIONS])
    used = set(Answer.objects.values_list("question_id", flat=True))
    used |= set(VersionAnswer.objects.values_list("question_id", flat=True))
    seeded.filter(pk__in=used).update(active=False)
    seeded.exclude(pk__in=used).delete()


class Migration(migrations.Migration):
    dependencies = [("clinical", "0010_anamnese_tipos_de_pergunta")]
    operations = [migrations.RunPython(seed, unseed)]
