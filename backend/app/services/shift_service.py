import uuid
from datetime import datetime, timezone
from decimal import Decimal

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.audit import write_audit
from app.core.errors import DomainError
from app.models.folio import FolioEntry
from app.models.pos import CashierShift, PosOrder, PosPayment


# ---------- Helpers ----------

async def get_shift(db: AsyncSession, shift_id: uuid.UUID) -> CashierShift:
    shift = (
        await db.execute(select(CashierShift).where(CashierShift.id == shift_id))
    ).scalar_one_or_none()
    if not shift:
        raise DomainError("Shift not found", status_code=404)
    return shift


async def get_current_shift(
    db: AsyncSession, outlet_id: uuid.UUID, cashier_id: uuid.UUID
) -> CashierShift | None:
    """The currently-open shift for THIS cashier at this outlet.

    Multiple cashiers can each have their own open shift at the same outlet.
    """
    return (
        await db.execute(
            select(CashierShift)
            .where(
                CashierShift.outlet_id == outlet_id,
                CashierShift.cashier_id == cashier_id,
                CashierShift.closed_at.is_(None),
            )
            .order_by(CashierShift.opened_at.desc())
            .limit(1)
        )
    ).scalar_one_or_none()


# ---------- Open / close ----------

async def open_shift(db: AsyncSession, payload, *, actor) -> CashierShift:
    existing = await get_current_shift(db, payload.outlet_id, actor.id)
    if existing:
        raise DomainError(
            f"You already have an open shift at this outlet ({existing.id}). "
            "Close it before opening a new one.",
            status_code=409,
        )

    shift = CashierShift(
        outlet_id=payload.outlet_id,
        cashier_id=actor.id,
        opening_float=payload.opening_float,
        opened_at=datetime.now(timezone.utc),
    )
    db.add(shift)
    await db.flush()

    await write_audit(
        db,
        user_id=actor.id,
        role=actor.role,
        action="shift.open",
        resource_type="cashier_shift",
        resource_id=str(shift.id),
        after={
            "outlet_id": str(payload.outlet_id),
            "opening_float": str(payload.opening_float),
        },
    )
    await db.commit()
    await db.refresh(shift)
    return shift


async def close_shift(
    db: AsyncSession, shift_id: uuid.UUID, payload, *, actor
) -> CashierShift:
    shift = await get_shift(db, shift_id)
    if shift.closed_at is not None:
        raise DomainError("Shift is already closed", status_code=409)

    # Block if there are unsettled orders on this shift
    unsettled = (
        await db.execute(
            select(PosOrder.id)
            .where(
                PosOrder.shift_id == shift.id,
                PosOrder.status.in_(["open", "confirmed"]),
            )
            .limit(1)
        )
    ).scalar_one_or_none()
    if unsettled:
        raise DomainError(
            "Cannot close shift: there are unpaid orders on this shift. "
            "Confirm and pay, or void them first.",
            status_code=409,
        )

    expected_cash = await _expected_cash(db, shift)
    over_short = Decimal(payload.closing_count) - expected_cash

    shift.closing_count = payload.closing_count
    shift.over_short = over_short
    shift.closed_at = datetime.now(timezone.utc)
    shift.supervisor_id = actor.id

    await write_audit(
        db,
        user_id=actor.id,
        role=actor.role,
        action="shift.close",
        resource_type="cashier_shift",
        resource_id=str(shift.id),
        after={
            "closing_count": str(payload.closing_count),
            "expected_cash": str(expected_cash),
            "over_short": str(over_short),
        },
        reason=payload.notes,
    )
    await db.commit()
    await db.refresh(shift)
    return shift


# ---------- Summary ----------

async def shift_summary(db: AsyncSession, shift: CashierShift) -> dict:
    pos_rows = await _pos_payment_breakdown(db, shift)
    folio_rows = await _folio_payment_breakdown(db, shift)

    pos_total = sum((r["total"] for r in pos_rows), Decimal("0"))
    folio_total = sum((r["total"] for r in folio_rows), Decimal("0"))

    pos_cash = sum(
        (r["total"] for r in pos_rows if r["method"].lower() == "cash"), Decimal("0")
    )
    folio_cash = sum(
        (r["total"] for r in folio_rows if r["method"].lower() == "cash"), Decimal("0")
    )

    expected_cash = shift.opening_float + pos_cash + folio_cash
    expected_total = shift.opening_float + pos_total + folio_total

    counted = shift.closing_count
    variance = (counted - expected_cash) if counted is not None else None

    return {
        "shift_id": shift.id,
        "outlet_id": shift.outlet_id,
        "opened_at": shift.opened_at,
        "closed_at": shift.closed_at,
        "opening_float": shift.opening_float,
        "closing_count": counted,
        "over_short": shift.over_short,
        "pos_payments": pos_rows,
        "folio_payments": folio_rows,
        "pos_total": pos_total,
        "folio_total": folio_total,
        "expected_cash": expected_cash,
        "expected_total": expected_total,
        "counted_cash": counted,
        "cash_variance": variance,
    }


# ---------- Internal helpers (scoped to the shift's cashier + window) ----------

async def _expected_cash(db: AsyncSession, shift: CashierShift) -> Decimal:
    pos_cash = await _pos_cash_total(db, shift)
    folio_cash = await _folio_cash_total(db, shift)
    return shift.opening_float + pos_cash + folio_cash


async def _pos_cash_total(db: AsyncSession, shift: CashierShift) -> Decimal:
    total = (
        await db.execute(
            select(func.coalesce(func.sum(PosPayment.amount), 0)).where(
                PosPayment.method == "cash",
                PosPayment.created_by == shift.cashier_id,
                PosPayment.created_at >= shift.opened_at,
                PosPayment.created_at
                <= (shift.closed_at or datetime.now(timezone.utc)),
            )
        )
    ).scalar()
    return Decimal(str(total))


async def _folio_cash_total(db: AsyncSession, shift: CashierShift) -> Decimal:
    total = (
        await db.execute(
            select(func.coalesce(func.sum(-FolioEntry.amount), 0)).where(
                FolioEntry.entry_type == "payment",
                FolioEntry.posted_by == shift.cashier_id,
                FolioEntry.description.ilike("Payment — cash%"),
                FolioEntry.posted_at >= shift.opened_at,
                FolioEntry.posted_at
                <= (shift.closed_at or datetime.now(timezone.utc)),
            )
        )
    ).scalar()
    return Decimal(str(total))


async def _pos_payment_breakdown(
    db: AsyncSession, shift: CashierShift
) -> list[dict]:
    rows = (
        await db.execute(
            select(
                PosPayment.method,
                func.count(PosPayment.id),
                func.sum(PosPayment.amount),
            )
            .where(
                PosPayment.created_by == shift.cashier_id,
                PosPayment.created_at >= shift.opened_at,
                PosPayment.created_at
                <= (shift.closed_at or datetime.now(timezone.utc)),
            )
            .group_by(PosPayment.method)
        )
    ).all()
    return [
        {"method": r[0], "count": r[1], "total": Decimal(str(r[2] or 0))}
        for r in rows
    ]


async def _folio_payment_breakdown(
    db: AsyncSession, shift: CashierShift
) -> list[dict]:
    rows = (
        await db.execute(
            select(
                FolioEntry.description,
                func.count(FolioEntry.id),
                func.sum(-FolioEntry.amount),
            )
            .where(
                FolioEntry.entry_type == "payment",
                FolioEntry.posted_by == shift.cashier_id,
                FolioEntry.posted_at >= shift.opened_at,
                FolioEntry.posted_at
                <= (shift.closed_at or datetime.now(timezone.utc)),
            )
            .group_by(FolioEntry.description)
        )
    ).all()

    out: list[dict] = []
    for desc, count, total in rows:
        method = "unknown"
        if desc and "—" in desc:
            method = desc.split("—")[-1].strip()
        out.append(
            {"method": method, "count": count, "total": Decimal(str(total or 0))}
        )
    return out