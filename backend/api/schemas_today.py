from datetime import date, datetime

from .routers.compliance import PendingOut
from .routers.returns import ReturnItem
from .schemas import ORM
from .schemas_inventory import LotOut
from .schemas_overview import OverviewOut


class VisitOut(ORM):
    id: int
    starts_at: datetime
    ends_at: datetime
    kind: str
    status: str
    notes: str  # vazio com dados ocultos
    patient_id: int | None  # nulo = ainda não é paciente
    name: str  # "Dados ocultos" quando o paciente teve os dados ocultos
    phone: str
    age: int | None
    hidden: bool
    overview: OverviewOut | None


class NextDayOut(ORM):
    date: date
    visits: list[VisitOut]


class ReviewOut(ORM):
    patient_id: int
    name: str
    phone: str
    hidden: bool
    applied_at: datetime
    days: int  # dias desde a última toxina


class ReturnsPart(ORM):
    count: int
    items: list[ReturnItem]


class PendingPart(ORM):
    count: int
    items: list[PendingOut]


class LotsPart(ORM):
    expired: list[LotOut]
    expiring: list[LotOut]


class OpenBudgetOut(ORM):
    budget_id: int
    patient_id: int
    patient_name: str
    balance_cents: int


class OpenBalancePart(ORM):
    cents: int
    budgets: int
    items: list[OpenBudgetOut]


class TodayOut(ORM):
    date: date
    visits: list[VisitOut]
    next_day: NextDayOut | None
    reviews: list[ReviewOut]
    returns: ReturnsPart
    pending: PendingPart
    lots: LotsPart
    open_balance: OpenBalancePart
