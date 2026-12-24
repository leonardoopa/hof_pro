"""Tela Hoje e contadores do menu."""

from django.utils import timezone
from fastapi import APIRouter, Depends
from pydantic import BaseModel

from apps.accounts.models import User

from .. import compliance_logic, returns_logic
from ..deps import current_user
from ..orm import orm
from .inventory import alert_lots

router = APIRouter(tags=["hoje"])


class NavCountsOut(BaseModel):
    returns_overdue: int
    pending_high: int
    lots_alert: int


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
