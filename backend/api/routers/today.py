"""Tela Hoje e contadores do menu."""

from django.utils import timezone
from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel

from apps.accounts.models import User
from apps.audit.models import AccessLog

from .. import compliance_logic, returns_logic, today_logic
from ..audit import log_access
from ..deps import current_user
from ..orm import orm
from ..schemas_today import TodayOut
from .inventory import _lot_out, alert_lots

router = APIRouter(tags=["hoje"])


class NavCountsOut(BaseModel):
    returns_overdue: int
    pending_high: int
    lots_alert: int


@router.get("/today", response_model=TodayOut)
@orm
def today_queue(request: Request, user: User = Depends(current_user)):
    """A fila do dia da tela Hoje: atendimentos com a visão geral de cada paciente e o que cabe entre um e outro."""
    data = today_logic.today_for(user)
    lots = [_lot_out(lot, data["date"]) for lot in alert_lots(user, data["date"]).select_related("product")]
    log_access(user, AccessLog.Action.VIEW, "hoje", user.id, request)  # lista nomes e telefones
    return data | {"lots": {"expired": [l for l in lots if l.expired], "expiring": [l for l in lots if not l.expired]}}


@router.get("/nav-counts", response_model=NavCountsOut)
@orm
def nav_counts(user: User = Depends(current_user)):
    """O que pede ação em cada tela do menu: retorno vencido, pendência alta e lote vencido ou vencendo. Só números."""
    today = timezone.localdate()
    return NavCountsOut(
        returns_overdue=sum(r["status"] == "vencido" for r in returns_logic.due_returns(user, today, within_days=0)),
        pending_high=compliance_logic.count_by_severity(compliance_logic.pending_items(user))["alta"],
        lots_alert=alert_lots(user, today).count(),
    )
