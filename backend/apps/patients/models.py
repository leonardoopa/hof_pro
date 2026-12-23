import uuid

from django.conf import settings
from django.db import models
from django.db.models import Q


class Patient(models.Model):
    owner = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="patients")
    full_name = models.CharField("nome completo", max_length=150)
    birth_date = models.DateField("nascimento", null=True, blank=True)
    phone = models.CharField("telefone", max_length=30, blank=True)
    email = models.EmailField("e-mail", blank=True)
    cpf = models.CharField("CPF", max_length=11, blank=True, default="")  # só dígitos; vazio em pacientes antigos
    notes = models.TextField("observações", blank=True)
    anonymized_at = models.DateTimeField("anonimizado em", null=True, blank=True)  # preenchido = dados ocultos, ver PatientHiddenData
    archived_at = models.DateTimeField("arquivado em", null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["full_name"]
        constraints = [
            # Ativo ou arquivado, o CPF é de um paciente só por profissional. Oculto fica com CPF vazio.
            models.UniqueConstraint(fields=["owner", "cpf"], condition=~Q(cpf=""), name="uniq_patient_cpf_per_owner"),
        ]

    def __str__(self):
        return self.full_name


class PatientHiddenData(models.Model):
    """Cópia dos dados pessoais feita ao ocultá-los, uma linha por vez. Só a rota `reveal` lê daqui:
    o resto do sistema lê o Patient já mascarado, então tela ou documento novo não vaza o dado."""

    patient = models.ForeignKey(Patient, on_delete=models.PROTECT, related_name="hidden_data")
    full_name = models.CharField("nome completo", max_length=150)
    birth_date = models.DateField("nascimento", null=True, blank=True)
    phone = models.CharField("telefone", max_length=30, blank=True)
    email = models.EmailField("e-mail", blank=True)
    cpf = models.CharField("CPF", max_length=11, blank=True, default="")
    notes = models.TextField("observações", blank=True)
    hidden_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-id"]


def photo_path(instance, filename):
    return f"patients/{instance.patient.owner_id}/{instance.patient_id}/{uuid.uuid4().hex}.jpg"


class PatientPhoto(models.Model):
    class Kind(models.TextChoices):
        FRONTAL = "frontal", "Frontal"
        PROFILE_RIGHT = "perfil_direito", "Perfil direito"
        PROFILE_LEFT = "perfil_esquerdo", "Perfil esquerdo"
        OTHER = "outra", "Outra"
        LABEL = "etiqueta", "Etiqueta"  # etiqueta da caixa do produto (marca, lote, validade), não é foto do rosto

    patient = models.ForeignKey(Patient, on_delete=models.CASCADE, related_name="photos")
    image = models.ImageField(upload_to=photo_path)
    width = models.PositiveIntegerField(default=0)
    height = models.PositiveIntegerField(default=0)
    kind = models.CharField(max_length=20, choices=Kind.choices, default=Kind.FRONTAL)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
