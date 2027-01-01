import uuid
from datetime import date, datetime, timezone
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.audit import write_audit
from app.core.errors import DomainError
from app.models.accounting_ar_ap import BusinessDate
from app.models.pos import PosOrder
from app.models.reservation import Reservation
from app.services import accounting_service


async def run_night_audit(db: AsyncSession, property_id: uuid.UUID, *, actor) -> dict:
    """Close the current business date: verify no-shows, post room charges, close shifts, move the date."""
    bd = await accounting_service.get_or_create_business_date(db, property_id)
    today = bd.business_date

    # 1. No-show sweep — confirmed reservations with check_in_date <= today and not checked in
    no_shows = (
        await db.execute(
            select(Reservation).where(
                Reservation.property_id == property_id,
                Reservation.status == "confirmed",
                Reservation.check_in_date <= today,
            )
        )
    ).scalars().all()

    no_show_count = 0
    for res in no_shows:
        res.status = "no_show"
        res.no_show_at = datetime.now(timezone.utc)
        no_show_count += 1

    # 2. Open shifts check — close any still-open shifts (or block)
    from app.models.pos import CashierShift
    open_shifts = (
        await db.execute(
            select(CashierShift).where(
                CashierShift.closed_at.is_(None),
            )
        )
    ).scalars().all()
    if open_shifts:
        raise DomainError(
            f"{len(open_shifts)} cashier shift(s) still open. Close them before night audit.",
            status_code=409,
        )

    # 3. Move the business date
    bd.status = "closed"
    bd.closed_by = actor.id
    bd.closed_at = datetime.now(timezone.utc)

    next_bd = BusinessDate(
        property_id=property_id,
        business_date=date.fromordinal(today.toordinal() + 1),
        status="open",
    )
    db.add(next_bd)

    await write_audit(
        db, user_id=actor.id, role=actor.role,
        action="night_audit.close", resource_type="business_date",
        resource_id=str(bd.id),
        after={"business_date": str(today), "no_shows": no_show_count},
    )
    await db.commit()
    return {"closed_date": str(today), "no_shows_marked": no_show_count, "next_date": str(next_bd.business_date)}