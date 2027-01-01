from datetime import date, datetime, timezone

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.permissions import require
from app.db.session import get_db
from app.models.bar import BarBottle
from app.models.inventory import StockBalance, StockItem
from app.models.pos import CashierShift, PosOrder
from app.models.property import Room
from app.models.reservation import Reservation
from app.schemas.dashboard import DashboardSummary
from app.services import report_service
from decimal import Decimal

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


@router.get("/summary", response_model=DashboardSummary)
async def dashboard_summary(
    property_id: str,
    db: AsyncSession = Depends(get_db),
    actor=Depends(require("room", "read")),
):
    import uuid as _uuid
    pid = _uuid.UUID(property_id)
    today = date.today()
    start = datetime.combine(today, datetime.min.time()).replace(tzinfo=timezone.utc)
    end = datetime.combine(today, datetime.max.time()).replace(tzinfo=timezone.utc)

    role = actor.role
    greeting = f"Welcome back, {actor.full_name or actor.email}"

    # Front desk
    arrivals = (await db.execute(
        select(func.count(Reservation.id)).where(
            Reservation.property_id == pid,
            Reservation.check_in_date == today,
            Reservation.status.in_(["confirmed", "pending"]),
        )
    )).scalar() or 0

    departures = (await db.execute(
        select(func.count(Reservation.id)).where(
            Reservation.property_id == pid,
            Reservation.check_out_date == today,
            Reservation.status == "checked_in",
        )
    )).scalar() or 0

    in_house = (await db.execute(
        select(func.count(Reservation.id)).where(
            Reservation.property_id == pid,
            Reservation.status == "checked_in",
        )
    )).scalar() or 0

    pending = (await db.execute(
        select(func.count(Reservation.id)).where(
            Reservation.property_id == pid,
            Reservation.status == "pending",
        )
    )).scalar() or 0

    rooms_total = (await db.execute(
        select(func.count(Room.id)).where(Room.property_id == pid)
    )).scalar() or 0

    rooms_occupied = (await db.execute(
        select(func.count(Room.id)).where(
            Room.property_id == pid, Room.status == "occupied"
        )
    )).scalar() or 0

    rooms_dirty = (await db.execute(
        select(func.count(Room.id)).where(
            Room.property_id == pid, Room.housekeeping_status == "dirty"
        )
    )).scalar() or 0

    rooms_available = max(rooms_total - rooms_occupied, 0)

    # F&B
    open_shifts = (await db.execute(
        select(func.count(CashierShift.id)).where(CashierShift.closed_at.is_(None))
    )).scalar() or 0

    pos_orders_today = (await db.execute(
        select(func.count(PosOrder.id)).where(
            PosOrder.created_at >= start, PosOrder.created_at <= end
        )
    )).scalar() or 0

    pos_revenue_today = (await db.execute(
        select(func.coalesce(func.sum(PosOrder.total), 0)).where(
            PosOrder.status == "paid",
            PosOrder.created_at >= start,
            PosOrder.created_at <= end,
        )
    )).scalar() or 0

    # Inventory / bar
    low_stock = (await db.execute(
        select(func.count(StockBalance.stock_item_id))
        .join(StockItem, StockItem.id == StockBalance.stock_item_id)
        .where(StockBalance.quantity <= StockItem.reorder_level)
    )).scalar() or 0

    bar_open = (await db.execute(
        select(func.count(BarBottle.id)).where(BarBottle.status == "open")
    )).scalar() or 0

    bar_expired = (await db.execute(
        select(func.count(BarBottle.id)).where(
            BarBottle.status == "open",
            BarBottle.expires_at.is_not(None),
            BarBottle.expires_at < datetime.now(timezone.utc),
        )
    )).scalar() or 0

    # Finance (optional — no GL data means 0)
    revenue_mtd = Decimal("0")
    expense_mtd = Decimal("0")
    net_income_mtd = Decimal("0")
    if role in ("super_admin", "general_manager", "auditor", "accountant"):
        try:
            mtd_start = today.replace(day=1)
            inc = await report_service.income_statement(db, pid, mtd_start, today)
            revenue_mtd = inc["total_revenue"]
            expense_mtd = inc["total_expense"]
            net_income_mtd = inc["net_income"]
        except Exception:
            pass

    # Occupancy / ADR / RevPAR for the last 30 days
    occupancy_pct = 0.0
    adr = Decimal("0")
    revpar = Decimal("0")
    try:
        from datetime import timedelta
        d30 = today - timedelta(days=30)
        occ = await report_service.occupancy(db, pid, d30, today)
        adr_data = await report_service.adr(db, pid, d30, today)
        rev_data = await report_service.revpar(db, pid, d30, today)
        occupancy_pct = occ["occupancy_pct"]
        adr = adr_data["adr"]
        revpar = rev_data["revpar"]
    except Exception:
        pass

    return DashboardSummary(
        role=role,
        greeting=greeting,
        arrivals_today=arrivals,
        departures_today=departures,
        in_house=in_house,
        pending_reservations=pending,
        rooms_total=rooms_total,
        rooms_available=rooms_available,
        rooms_occupied=rooms_occupied,
        rooms_dirty=rooms_dirty,
        open_shifts=open_shifts,
        pos_orders_today=pos_orders_today,
        pos_revenue_today=Decimal(str(pos_revenue_today)),
        low_stock_items=low_stock,
        bar_open_bottles=bar_open,
        bar_expired_bottles=bar_expired,
        revenue_mtd=revenue_mtd,
        expense_mtd=expense_mtd,
        net_income_mtd=net_income_mtd,
        occupancy_pct=occupancy_pct,
        adr=adr,
        revpar=revpar,
    )