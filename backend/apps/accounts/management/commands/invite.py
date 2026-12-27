from django.core.management.base import BaseCommand

from apps.accounts.models import Invite


class Command(BaseCommand):
    help = "Cria um convite de cadastro, que vale para uma conta, e mostra o link."

    def add_arguments(self, parser):
        parser.add_argument("note", help="Para quem é o convite.")

    def handle(self, *args, note, **options):
        self.stdout.write(Invite.objects.create(note=note).link)
