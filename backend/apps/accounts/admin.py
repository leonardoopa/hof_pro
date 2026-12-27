from django.contrib import admin
from django.contrib.auth.admin import UserAdmin
from django.http import HttpResponseRedirect
from django.urls import reverse

from apps.audit.retention import KeepRecordsAdmin

from .models import Invite, User


@admin.register(User)
class HofUserAdmin(KeepRecordsAdmin, UserAdmin):
    ordering = ("email",)
    list_display = ("email", "full_name", "professional_title", "is_active", "is_staff")
    search_fields = ("email", "full_name")
    fieldsets = (
        (None, {"fields": ("email", "password")}),
        ("Perfil", {"fields": ("full_name", "professional_title", "license_number")}),
        ("Permissões", {"fields": ("is_active", "is_staff", "is_superuser", "groups", "user_permissions")}),
        ("Datas", {"fields": ("last_login", "date_joined")}),
    )
    add_fieldsets = (
        (None, {"classes": ("wide",), "fields": ("email", "full_name", "password1", "password2")}),
    )


@admin.register(Invite)
class InviteAdmin(KeepRecordsAdmin):
    list_display = ("note", "situation", "link", "user", "created_at")
    search_fields = ("note", "user__email", "user__full_name")
    fields = ("note", "active", "link", "user")
    readonly_fields = ("link", "user")

    @admin.display(description="situação")
    def situation(self, invite):
        return "usado" if invite.user_id else "aberto" if invite.active else "cancelado"

    @admin.display(description="link para enviar")
    def link(self, invite):
        return invite.link if invite.pk and invite.active and not invite.user_id else None

    def response_add(self, request, obj, post_url_continue=None):
        self.message_user(request, f"Convite pronto. Envie este link: {obj.link}")
        return HttpResponseRedirect(reverse("admin:accounts_invite_changelist"))
