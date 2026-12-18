import os
from pathlib import Path

from django.core.exceptions import ImproperlyConfigured
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR.parent / ".env")  # .env único na raiz do repositório; no Docker as variáveis vêm do compose

DEFAULT_SECRET = "dev-insecure-key-change-me-0123456789abcdef"
SECRET_KEY = os.environ.get("DJANGO_SECRET_KEY", DEFAULT_SECRET)
DEBUG = os.environ.get("DJANGO_DEBUG", "1") == "1"
ALLOWED_HOSTS = os.environ.get("DJANGO_ALLOWED_HOSTS", "localhost,127.0.0.1").split(",")

if not DEBUG and SECRET_KEY == DEFAULT_SECRET:
    raise ImproperlyConfigured("Defina DJANGO_SECRET_KEY em produção.")

INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "apps.accounts",
    "apps.patients",
    "apps.clinical",
    "apps.inventory",
    "apps.consent",
    "apps.guidance",
    "apps.audit",
    "apps.scheduling",
    "apps.safety",
    "apps.finance",
    "apps.assistant",
]

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
]

ROOT_URLCONF = "config.urls"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ]
        },
    }
]

AUTH_USER_MODEL = "accounts.User"

# PostgreSQL é o banco do projeto (Docker e produção). DB_ENGINE=sqlite roda sem servidor de banco (dev e testes).
if os.environ.get("DB_ENGINE", "postgres") == "sqlite":
    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.sqlite3",
            "NAME": BASE_DIR / "db.sqlite3",
            "TEST": {"NAME": BASE_DIR / "test_db.sqlite3"},
        }
    }
else:
    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.postgresql",
            "NAME": os.environ.get("DB_NAME", "hofpro"),
            "USER": os.environ.get("DB_USER", "hofpro"),
            "PASSWORD": os.environ.get("DB_PASSWORD", ""),
            "HOST": os.environ.get("DB_HOST", "localhost"),
            "PORT": os.environ.get("DB_PORT", "5432"),
        }
    }

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator", "OPTIONS": {"min_length": 8}},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

LANGUAGE_CODE = "pt-br"
TIME_ZONE = "America/Sao_Paulo"
USE_I18N = True
USE_TZ = True

STATIC_URL = "/static/"
STATIC_ROOT = BASE_DIR / "staticfiles"

# Fotos de pacientes são dados sensíveis: ficam fora de qualquer rota pública
# e só saem pela API autenticada (/api/photos/{id}/file).
MEDIA_ROOT = Path(os.environ.get("MEDIA_ROOT", BASE_DIR / "media"))

JWT_ALGORITHM = "HS256"
JWT_LIFETIME_HOURS = int(os.environ.get("JWT_LIFETIME_HOURS", "12"))
CORS_ORIGINS = [o for o in os.environ.get("CORS_ORIGINS", "http://localhost:5173").split(",") if o]
MAX_UPLOAD_MB = 12

# Aviso (não bloqueio) de toxina aplicada de novo antes deste intervalo. 84 dias = 12 semanas, número citado em
# literatura de uso terapêutico; para estética não há consenso brasileiro. A clínica ajusta pelo próprio protocolo.
TOXIN_MIN_INTERVAL_DAYS = int(os.environ.get("TOXIN_MIN_INTERVAL_DAYS", "84"))

# Atrás de proxy com HTTPS (Caddy do domínio): o Django aceita o POST do admin vindo destas origens.
CSRF_TRUSTED_ORIGINS = [o for o in os.environ.get("CSRF_TRUSTED_ORIGINS", "").split(",") if o]
# Com HTTPS (todas as origens https://), os cookies do admin só trafegam cifrados.
if CSRF_TRUSTED_ORIGINS and all(o.startswith("https://") for o in CSRF_TRUSTED_ORIGINS):
    SESSION_COOKIE_SECURE = CSRF_COOKIE_SECURE = True
