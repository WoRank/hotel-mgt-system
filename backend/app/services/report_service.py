import uuid
from datetime import date, datetime, timezone
from decimal import Decimal

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.inventory import StockBalance, StockItem, StockMovement
from app.models.pos import PosOrder
from app.models.property import Room
from app.models.reservation import Reservation, ReservationRoom


async def occupancy(
    db: AsyncSession, property_id: uuid.UUID, date_from: date, date_to: date
) -> dict:
    """Room nights available = total rooms × days in range.
    Room nights sold = sum of nights for checked-in/checked-out reservations overlapping the range."""
    days = (date_to - date_from).days + 1
    rooms_total = (
        await db.execute(
            select(func.count(Room.id)).where(Room.property_id == property_id)
        )
    ).scalar() or 0

    room_nights_available = rooms_total * days

    # Count room nights for reservations that overlap the period
    res_rows = (
        await db.execute(
            select(Reservation.check_in_date, Reservation.check_out_date)
            .where(
                Reservation.property_id == property_id,
                Reservation.status.in_(["checked_in", "checked_out"]),
                Reservation.check_in_date <= date_to,
                Reservation.check_out_date >= date_from,
            )
        )
    ).all()

    room_nights_sold = 0
    for ci, co in res_rows:
        # Each reservation may have multiple rooms — but this simple version treats it as 1
        overlap_start = max(ci, date_from)
        overlap_end = min(co, date_to)
        nights = max((overlap_end - overlap_start).days, 0)
        room_nights_sold += nights

    occupancy_pct = (
        (room_nights_sold / room_nights_available) * 100
        if room_nights_available > 0
        else 0
    )

    # Today's snapshot
    today = date.today()
    rooms_sold_today = (
        await db.execute(
            select(func.count(Reservation.id)).where(
                Reservation.property_id == property_id,
                Reservation.status == "checked_in",
            )
        )
    ).scalar() or 0

    return {
        "property_id": property_id,
        "date_from": date_from,
        "date_to": date_to,
        "room_nights_available": room_nights_available,
        "room_nights_sold": room_nights_sold,
        "occupancy_pct": round(occupancy_pct, 1),
        "rooms_sold_today": rooms_sold_today,
        "rooms_available_today": max(rooms_total - rooms_sold_today, 0),
    }


async def adr(
    db: AsyncSession, property_id: uuid.UUID, date_from: date, date_to: date
) -> dict:
    """ADR = room revenue / room nights sold."""
    res_rows = (
        await db.execute(
            select(Reservation.total_amount)
            .where(
                Reservation.property_id == property_id,
                Reservation.status.in_(["checked_in", "checked_out"]),
                Reservation.check_in_date <= date_to,
                Reservation.check_out_date >= date_from,
            )
        )
    ).all()
    room_revenue = sum((Decimal(str(r[0] or 0)) for r in res_rows), Decimal("0"))
    nights = await _room_nights_sold(db, property_id, date_from, date_to)
    return {
        "property_id": property_id,
        "date_from": date_from,
        "date_to": date_to,
        "room_revenue": room_revenue,
        "room_nights_sold": nights,
        "adr": (room_revenue / nights) if nights > 0 else Decimal("0"),
    }


async def revpar(
    db: AsyncSession, property_id: uuid.UUID, date_from: date, date_to: date
) -> dict:
    """RevPAR = room revenue / room nights available."""
    occ = await occupancy(db, property_id, date_from, date_to)
    adr_data = await adr(db, property_id, date_from, date_to)
    return {
        "property_id": property_id,
        "date_from": date_from,
        "date_to": date_to,
        "room_revenue": adr_data["room_revenue"],
        "room_nights_available": occ["room_nights_available"],
        "revpar": (
            adr_data["room_revenue"] / occ["room_nights_available"]
            if occ["room_nights_available"] > 0
            else Decimal("0")
        ),
    }


async def outlet_sales(
    db: AsyncSession, outlet_id: uuid.UUID, date_from: date, date_to: date
) -> dict:
    from app.models.property import Outlet

    outlet = (
        await db.execute(select(Outlet).where(Outlet.id == outlet_id))
    ).scalar_one_or_none()

    start = datetime.combine(date_from, datetime.min.time()).replace(tzinfo=timezone.utc)
    end = datetime.combine(date_to, datetime.max.time()).replace(tzinfo=timezone.utc)

    orders = (
        await db.execute(
            select(PosOrder).where(
                PosOrder.outlet_id == outlet_id,
                PosOrder.status == "paid",
                PosOrder.created_at >= start,
                PosOrder.created_at <= end,
            )
        )
    ).scalars().all()

    total = sum((Decimal(str(o.total or 0)) for o in orders), Decimal("0"))
    count = len(orders)
    return {
        "outlet_id": outlet_id,
        "outlet_name": outlet.name if outlet else "Unknown",
        "date_from": date_from,
        "date_to": date_to,
        "order_count": count,
        "total_sales": total,
        "average_spend": (total / count) if count > 0 else Decimal("0"),
    }


async def daily_revenue(
    db: AsyncSession, property_id: uuid.UUID, target_date: date
) -> dict:
    """Room revenue (from checked-in/out reservations) + POS revenue (paid orders) for the date."""
    start = datetime.combine(target_date, datetime.min.time()).replace(tzinfo=timezone.utc)
    end = datetime.combine(target_date, datetime.max.time()).replace(tzinfo=timezone.utc)

    room_rev = (
        await db.execute(
            select(func.coalesce(func.sum(Reservation.total_amount), 0)).where(
                Reservation.property_id == property_id,
                Reservation.status.in_(["checked_in", "checked_out"]),
                Reservation.check_in_date <= target_date,
                Reservation.check_out_date >= target_date,
            )
        )
    ).scalar() or 0

    pos_rev = (
        await db.execute(
            select(func.coalesce(func.sum(PosOrder.total), 0)).where(
                PosOrder.status == "paid",
                PosOrder.created_at >= start,
                PosOrder.created_at <= end,
            )
        )
    ).scalar() or 0

    return {
        "property_id": property_id,
        "date": target_date,
        "room_revenue": Decimal(str(room_rev)),
        "pos_revenue": Decimal(str(pos_rev)),
        "total_revenue": Decimal(str(room_rev)) + Decimal(str(pos_rev)),
    }


async def inventory_valuation(db: AsyncSession, store_id: uuid.UUID) -> dict:
    balances = (
        await db.execute(
            select(StockBalance).where(StockBalance.store_id == store_id)
        )
    ).scalars().all()

    rows = []
    total = Decimal("0")
    for b in balances:
        item = (
            await db.execute(select(StockItem).where(StockItem.id == b.stock_item_id))
        ).scalar_one_or_none()
        if not item:
            continue

        # Latest receipt cost
        last = (
            await db.execute(
                select(StockMovement)
                .where(
                    StockMovement.store_id == store_id,
                    StockMovement.stock_item_id == item.id,
                    StockMovement.unit_cost.is_not(None),
                )
                .order_by(StockMovement.created_at.desc())
                .limit(1)
            )
        ).scalar_one_or_none()
        unit_cost = last.unit_cost if last and last.unit_cost else Decimal("0")
        value = b.quantity * unit_cost
        rows.append({
            "stock_item_id": item.id,
            "stock_item_name": item.name,
            "unit": item.unit,
            "quantity": b.quantity,
            "unit_cost": unit_cost,
            "total_value": value,
        })
        total += value

    return {"store_id": store_id, "rows": rows, "total_value": total}


async def _room_nights_sold(
    db: AsyncSession, property_id: uuid.UUID, date_from: date, date_to: date
) -> int:
    res_rows = (
        await db.execute(
            select(Reservation.check_in_date, Reservation.check_out_date)
            .where(
                Reservation.property_id == property_id,
                Reservation.status.in_(["checked_in", "checked_out"]),
                Reservation.check_in_date <= date_to,
                Reservation.check_out_date >= date_from,
            )
        )
    ).all()
    nights = 0
    for ci, co in res_rows:
        overlap_start = max(ci, date_from)
        overlap_end = min(co, date_to)
        nights += max((overlap_end - overlap_start).days, 0)
    return nights

# ---------- Financial reports (GL-based) ----------

async def trial_balance(
    db: AsyncSession, property_id: uuid.UUID, as_of: date
) -> list[dict]:
    """Every account's debit / credit / balance up to as_of."""
    from app.models.accounting import Account, JournalEntry, JournalLine

    rows = (
        await db.execute(
            select(
                Account.code,
                Account.name,
                Account.type,
                Account.department,
                func.coalesce(func.sum(JournalLine.debit), 0).label("debit"),
                func.coalesce(func.sum(JournalLine.credit), 0).label("credit"),
            )
            .join(JournalLine, JournalLine.account_id == Account.id)
            .join(JournalEntry, JournalEntry.id == JournalLine.entry_id)
            .where(
                JournalEntry.entry_date <= as_of,
                JournalEntry.status == "posted",
            )
            .group_by(Account.code, Account.name, Account.type, Account.department)
            .order_by(Account.code)
        )
    ).all()

    out = []
    total_dr = Decimal("0")
    total_cr = Decimal("0")
    for code, name, typ, dept, debit, credit in rows:
        dr = Decimal(str(debit))
        cr = Decimal(str(credit))
        total_dr += dr
        total_cr += cr
        out.append({
            "code": code,
            "name": name,
            "type": typ,
            "department": dept,
            "debit": dr,
            "credit": cr,
            "balance": dr - cr,
        })
    return out


async def income_statement(
    db: AsyncSession,
    property_id: uuid.UUID,
    date_from: date,
    date_to: date,
) -> dict:
    """Revenue − Expense = Net Income for the period, grouped by account."""
    from app.models.accounting import Account, JournalEntry, JournalLine

    rows = (
        await db.execute(
            select(
                Account.code,
                Account.name,
                Account.type,
                Account.department,
                func.coalesce(func.sum(JournalLine.debit), 0).label("debit"),
                func.coalesce(func.sum(JournalLine.credit), 0).label("credit"),
            )
            .join(JournalLine, JournalLine.account_id == Account.id)
            .join(JournalEntry, JournalEntry.id == JournalLine.entry_id)
            .where(
                JournalEntry.entry_date >= date_from,
                JournalEntry.entry_date <= date_to,
                JournalEntry.status == "posted",
                Account.type.in_(["revenue", "expense"]),
            )
            .group_by(Account.code, Account.name, Account.type, Account.department)
            .order_by(Account.type, Account.code)
        )
    ).all()

    revenue_lines = []
    expense_lines = []
    total_revenue = Decimal("0")
    total_expense = Decimal("0")

    for code, name, typ, dept, debit, credit in rows:
        dr = Decimal(str(debit))
        cr = Decimal(str(credit))
        if typ == "revenue":
            amount = cr - dr
            total_revenue += amount
            revenue_lines.append({
                "code": code, "name": name, "department": dept,
                "amount": amount,
            })
        else:
            amount = dr - cr
            total_expense += amount
            expense_lines.append({
                "code": code, "name": name, "department": dept,
                "amount": amount,
            })

    return {
        "date_from": date_from,
        "date_to": date_to,
        "revenue_lines": revenue_lines,
        "expense_lines": expense_lines,
        "total_revenue": total_revenue,
        "total_expense": total_expense,
        "net_income": total_revenue - total_expense,
    }


async def balance_sheet(
    db: AsyncSession, property_id: uuid.UUID, as_of: date
) -> dict:
    """Assets = Liabilities + Equity (+ retained earnings = revenue − expense)."""
    from app.models.accounting import Account, JournalEntry, JournalLine

    rows = (
        await db.execute(
            select(
                Account.code,
                Account.name,
                Account.type,
                func.coalesce(func.sum(JournalLine.debit), 0).label("debit"),
                func.coalesce(func.sum(JournalLine.credit), 0).label("credit"),
            )
            .join(JournalLine, JournalLine.account_id == Account.id)
            .join(JournalEntry, JournalEntry.id == JournalLine.entry_id)
            .where(
                JournalEntry.entry_date <= as_of,
                JournalEntry.status == "posted",
                Account.type.in_(["asset", "liability", "equity", "revenue", "expense"]),
            )
            .group_by(Account.code, Account.name, Account.type)
            .order_by(Account.type, Account.code)
        )
    ).all()

    assets, liabilities, equity = [], [], []
    total_assets = Decimal("0")
    total_liabilities = Decimal("0")
    total_equity = Decimal("0")
    revenue_total = Decimal("0")
    expense_total = Decimal("0")

    for code, name, typ, debit, credit in rows:
        dr = Decimal(str(debit))
        cr = Decimal(str(credit))
        if typ == "asset":
            amount = dr - cr
            total_assets += amount
            assets.append({"code": code, "name": name, "amount": amount})
        elif typ == "liability":
            amount = cr - dr
            total_liabilities += amount
            liabilities.append({"code": code, "name": name, "amount": amount})
        elif typ == "equity":
            amount = cr - dr
            total_equity += amount
            equity.append({"code": code, "name": name, "amount": amount})
        elif typ == "revenue":
            revenue_total += cr - dr
        elif typ == "expense":
            expense_total += dr - cr

    retained_earnings = revenue_total - expense_total
    total_equity_with_retained = total_equity + retained_earnings

    return {
        "as_of": as_of,
        "assets": assets,
        "liabilities": liabilities,
        "equity": equity,
        "total_assets": total_assets,
        "total_liabilities": total_liabilities,
        "total_equity": total_equity_with_retained,
        "retained_earnings": retained_earnings,
        "balanced": total_assets == (total_liabilities + total_equity_with_retained),
    }


async def departmental_pl(
    db: AsyncSession,
    property_id: uuid.UUID,
    date_from: date,
    date_to: date,
) -> dict:
    """Revenue and expense per department — rooms, f&b, bar, housekeeping, admin."""
    from app.models.accounting import Account, JournalEntry, JournalLine

    rows = (
        await db.execute(
            select(
                func.coalesce(Account.department, "unassigned").label("dept"),
                Account.type,
                func.coalesce(func.sum(JournalLine.debit), 0).label("debit"),
                func.coalesce(func.sum(JournalLine.credit), 0).label("credit"),
            )
            .join(JournalLine, JournalLine.account_id == Account.id)
            .join(JournalEntry, JournalEntry.id == JournalLine.entry_id)
            .where(
                JournalEntry.entry_date >= date_from,
                JournalEntry.entry_date <= date_to,
                JournalEntry.status == "posted",
                Account.type.in_(["revenue", "expense"]),
            )
            .group_by("dept", Account.type)
        )
    ).all()

    by_dept: dict[str, dict] = {}
    for dept, typ, debit, credit in rows:
        dr = Decimal(str(debit))
        cr = Decimal(str(credit))
        if dept not in by_dept:
            by_dept[dept] = {"department": dept, "revenue": Decimal("0"), "expense": Decimal("0")}
        if typ == "revenue":
            by_dept[dept]["revenue"] += cr - dr
        else:
            by_dept[dept]["expense"] += dr - cr

    out = []
    for dept, data in sorted(by_dept.items()):
        profit = data["revenue"] - data["expense"]
        out.append({
            "department": dept,
            "revenue": data["revenue"],
            "expense": data["expense"],
            "profit": profit,
            "margin_pct": round(
                float(profit / data["revenue"] * 100), 1
            ) if data["revenue"] > 0 else 0.0,
        })
    return {
        "date_from": date_from,
        "date_to": date_to,
        "departments": out,
    }


async def financial_ratios(
    db: AsyncSession,
    property_id: uuid.UUID,
    date_from: date,
    date_to: date,
) -> dict:
    """Key ratios: GOP margin, payroll %, cost of sales %, revenue per available room."""
    inc = await income_statement(db, property_id, date_from, date_to)
    revpar_data = await revpar(db, property_id, date_from, date_to)

    revenue = inc["total_revenue"]
    expense = inc["total_expense"]
    net_income = inc["net_income"]
    gop_margin = (net_income / revenue * 100) if revenue > 0 else Decimal("0")

    # Payroll and COGS — approximate from account codes/names
    from app.models.accounting import Account, JournalEntry, JournalLine
    rows = (
        await db.execute(
            select(
                Account.code, Account.name,
                func.coalesce(func.sum(JournalLine.debit - JournalLine.credit), 0).label("expense"),
            )
            .join(JournalLine, JournalLine.account_id == Account.id)
            .join(JournalEntry, JournalEntry.id == JournalLine.entry_id)
            .where(
                JournalEntry.entry_date >= date_from,
                JournalEntry.entry_date <= date_to,
                JournalEntry.status == "posted",
                Account.type == "expense",
            )
            .group_by(Account.code, Account.name)
        )
    ).all()

    payroll = Decimal("0")
    cogs = Decimal("0")
    for code, name, expense_amt in rows:
        exp = Decimal(str(expense_amt))
        lower = (name or "").lower()
        if "payroll" in lower or "salary" in lower or "wage" in lower:
            payroll += exp
        elif "cost of" in lower or "cogs" in lower or code.startswith("5"):
            cogs += exp

    payroll_pct = (payroll / revenue * 100) if revenue > 0 else Decimal("0")
    cogs_pct = (cogs / revenue * 100) if revenue > 0 else Decimal("0")

    return {
        "date_from": date_from,
        "date_to": date_to,
        "total_revenue": revenue,
        "total_expense": expense,
        "net_income": net_income,
        "gop_margin_pct": round(float(gop_margin), 1),
        "payroll": payroll,
        "payroll_pct": round(float(payroll_pct), 1),
        "cogs": cogs,
        "cogs_pct": round(float(cogs_pct), 1),
        "revpar": revpar_data["revpar"],
    }