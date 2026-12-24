"""Alertas clínicos: o que a anamnese diz e a profissional precisa ver antes de aplicar.

É destaque de leitura, não classificação de risco: cada alerta é uma resposta "sim" do paciente, na ordem abaixo.
Fumante e procedimentos anteriores ficam só na anamnese.
"""

from apps.clinical.models import Anamnesis

ALERTS = {
    "alergias": "Alergia",
    "gestante-lactante": "Gestante ou lactante",
    "infeccao-ativa": "Infecção ou lesão na região",
    "coagulacao": "Coagulação ou anticoagulante",
    "reacao-previa": "Reação a procedimento anterior",
    "autoimune": "Doença autoimune",
    "doenca-sistemica": "Doença sistêmica",
    "medicamentos": "Medicamento contínuo",
    "oncologico": "Tratamento oncológico",
    "isotretinoina": "Isotretinoína nos últimos 6 meses",
    "queloide": "Tendência a queloide",
    "herpes": "Herpes labial recorrente",
    "preenchimento-permanente": "Preenchimento permanente na face",
}
_ORDER = {key: i for i, key in enumerate(ALERTS)}


def alerts_for(patient_ids: list[int]) -> dict[int, list[dict]]:
    """Alertas por paciente, numa consulta. Quem não tem anamnese não aparece no dicionário: "não respondeu" não pode
    ser lido como "sem alertas"."""
    rows = Anamnesis.objects.filter(patient_id__in=patient_ids).values_list(
        "patient_id", "answers__question__key", "answers__answer", "answers__detail"
    )
    out: dict[int, list[dict]] = {}
    for patient_id, key, yes, detail in rows:
        alerts = out.setdefault(patient_id, [])
        if yes and key in ALERTS:
            level = "alergia" if key == "alergias" else "atencao"
            alerts.append({"key": key, "label": ALERTS[key], "detail": detail, "level": level})
    for alerts in out.values():
        alerts.sort(key=lambda a: _ORDER[a["key"]])
    return out
