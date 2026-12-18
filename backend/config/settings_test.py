import os
import tempfile

from .settings import *  # noqa: F401,F403

# Padrão: SQLite, sem servidor. TEST_DB_ENGINE=postgres usa o PostgreSQL de DB_HOST/DB_PORT (como na CI),
# e o pytest-django cria e apaga o banco test_<DB_NAME> sozinho.
if os.environ.get("TEST_DB_ENGINE") != "postgres":
    # Execuções paralelas (vários agentes/terminais) usam um arquivo por nome: HOFPRO_TEST_DB=meu.sqlite3
    _DB_FILE = os.environ.get("HOFPRO_TEST_DB", "test_db.sqlite3")

    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.sqlite3",
            "NAME": BASE_DIR / _DB_FILE,  # noqa: F405
            "TEST": {"NAME": BASE_DIR / _DB_FILE},  # noqa: F405
        }
    }
MEDIA_ROOT = tempfile.mkdtemp(prefix="hofpro-media-")
PASSWORD_HASHERS = ["django.contrib.auth.hashers.MD5PasswordHasher"]
