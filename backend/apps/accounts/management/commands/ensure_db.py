import time

from django.core.management.base import BaseCommand, CommandError
from django.db import connection
from django.db.utils import OperationalError


class Command(BaseCommand):
    help = "Espera o banco aceitar conexões. O PostgreSQL do compose já cria o banco do projeto na primeira subida."

    def add_arguments(self, parser):
        parser.add_argument("--retries", type=int, default=60)
        parser.add_argument("--delay", type=float, default=2.0)

    def handle(self, *args, retries, delay, **options):
        last_error = None
        for attempt in range(1, retries + 1):
            try:
                connection.ensure_connection()
            except OperationalError as exc:
                last_error = exc
                connection.close()
                self.stdout.write(f"Aguardando o banco ({attempt}/{retries})…")
                time.sleep(delay)
            else:
                self.stdout.write(f"Banco '{connection.settings_dict['NAME']}' pronto.")
                return
        raise CommandError(f"Banco indisponível: {last_error}")
