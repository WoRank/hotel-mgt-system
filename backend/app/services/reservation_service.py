"""Domain logic for reservations. Raises DomainError on business rule violations.
All mutations write an audit event in the same transaction."""

import uuid
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.audit import write_audit
from app.core.errors import DomainError
from app.models.reservation import Reservation, ReservationRoom
from app.schemas.reservation import ReservationCreate


async def create_reservation(
    db: AsyncSession, payload: ReservationCreate, *, actor
) -> Reservation:
    total = sum((r.rate for r in payload.rooms), Decimal("0"))
    res = Reservation(
        property_id=payload.property_id,
        guest_id=payload.guest_id,
        check_in_date=payload.check_in_date,
        check_out_date=payload.check_out_date,
        total_amount=total,
    )
    db.add(res)
    await db.flush()  # get res.id

    for r in payload.rooms:
        db.add(ReservationRoom(
            reservation_id=res.id,
            room_id=r.room_id,
            rate=r.rate,
            check_in_date=payload.check_in_date,   # ← add this
            check_out_date=payload.check_out_date, # ← add this
        ))

    try:
        await db.flush()
    except IntegrityError as exc:
        await db.rollback()
        # Only the exclusion constraint maps to 409; surface other errors honestly
        if "no_overlapping_room_reservation" in str(exc.orig):
            raise DomainError(
                "Room is already booked for the selected dates",
                status_code=409,
            ) from exc
        raise DomainError(
            f"Database constraint violation: {exc.orig}",
            status_code=400,
        ) from exc

    await write_audit(
        db,
        user_id=actor.id,
        role=actor.role,
        action="reservation.create",
        resource_type="reservation",
        resource_id=str(res.id),
        after={"check_in": str(payload.check_in_date), "check_out": str(payload.check_out_date)},
    )
    await db.commit()
    return await get_reservation(db, res.id)

async def get_reservation(db: AsyncSession, res_id: uuid.UUID) -> Reservation:
    stmt = (
        select(Reservation)
        .options(selectinload(Reservation.rooms))
        .where(Reservation.id == res_id)
    )
    res = (await db.execute(stmt)).scalar_one_or_none()
    if not res:
        raise DomainError("Reservation not found", status_code=404)
    return res


async def cancel_reservation(db: AsyncSession, res_id: uuid.UUID, *, actor) -> Reservation:
    res = await get_reservation(db, res_id)
    if res.status in {"checked_in", "checked_out"}:
        raise DomainError("Cannot cancel a reservation in progress", status_code=409)
    before = {"status": res.status}
    res.status = "cancelled"
    await write_audit(
        db,
        user_id=actor.id,
        role=actor.role,
        action="reservation.cancel",
        resource_type="reservation",
        resource_id=str(res.id),
        before=before,
        after={"status": "cancelled"},
    )
    await db.commit()
    return res


async def check_in(db: AsyncSession, res_id: uuid.UUID, *, actor) -> Reservation:
    res = await get_reservation(db, res_id)
    if res.status != "booked":
        raise DomainError(f"Cannot check in from status '{res.status}'", status_code=409)
    res.status = "checked_in"
    await write_audit(
        db, user_id=actor.id, role=actor.role,
        action="reservation.check_in", resource_type="reservation",
        resource_id=str(res.id), after={"status": "checked_in"},
    )
    await db.commit()
    return res


async def check_out(db: AsyncSession, res_id: uuid.UUID, *, actor) -> Reservation:
    res = await get_reservation(db, res_id)
    if res.status != "checked_in":
        raise DomainError(f"Cannot check out from status '{res.status}'", status_code=409)
    res.status = "checked_out"
    await write_audit(
        db, user_id=actor.id, role=actor.role,
        action="reservation.check_out", resource_type="reservation",
        resource_id=str(res.id), after={"status": "checked_out"},
    )
    await db.commit()
    return res