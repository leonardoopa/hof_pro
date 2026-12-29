import secrets

from django.conf import settings
from django.contrib.auth.models import AbstractUser, BaseUserManager
from django.db import models


class UserManager(BaseUserManager):
    use_in_migrations = True

    def _create_user(self, email, password, **extra):
        if not email:
            raise ValueError("E-mail é obrigatório.")
        user = self.model(email=self.normalize_email(email).lower(), **extra)
        user.set_password(password)
        user.save(using=self._db)
        return user

    def create_user(self, email, password=None, **extra):
        extra.setdefault("is_staff", False)
        extra.setdefault("is_superuser", False)
        return self._create_user(email, password, **extra)

    def create_superuser(self, email, password=None, **extra):
        extra.setdefault("is_staff", True)
        extra.setdefault("is_superuser", True)
        return self._create_user(email, password, **extra)


class User(AbstractUser):
    """Profissional que usa o painel. Login por e-mail."""

    username = None
    email = models.EmailField("e-mail", unique=True)
    full_name = models.CharField("nome completo", max_length=150)
    professional_title = models.CharField("título", max_length=80, blank=True)  # ex.: Cirurgiã-Dentista
    license_number = models.CharField("registro no CRO", max_length=40, blank=True)

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS = ["full_name"]

    objects = UserManager()

    def __str__(self):
        return self.full_name or self.email


def new_token():
    return secrets.token_urlsafe(24)


class InviteQuerySet(models.QuerySet):
    def open(self):
        return self.filter(active=True, user=None)


class Invite(models.Model):
    """Convite de cadastro, enviado a quem assinou. Vale para uma conta só."""

    note = models.CharField("para quem", max_length=150)
    active = models.BooleanField("vale", default=True, help_text="Desmarque para cancelar o convite.")
    token = models.CharField("código", max_length=64, unique=True, default=new_token, editable=False)
    user = models.OneToOneField(
        User, verbose_name="conta criada", null=True, editable=False, on_delete=models.PROTECT, related_name="invite"
    )
    created_at = models.DateTimeField("criado em", auto_now_add=True)

    objects = InviteQuerySet.as_manager()

    class Meta:
        verbose_name = "convite"
        ordering = ["-created_at", "-id"]

    def __str__(self):
        return self.note

    @property
    def link(self):
        # O primeiro endereço de CORS_ORIGINS é o do site: em produção ele vem de PUBLIC_ORIGIN.
        return f"{settings.CORS_ORIGINS[0]}/cadastro?convite={self.token}"
