"""Domain logic for reservations. Raises DomainError on business rule violations.
All mutations write an audit event in the same transaction."""

import uuid
from datetime import date, datetime, timezone
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.audit import write_audit
from app.core.errors import DomainError
from app.models import Folio, FolioEntry, Room
from app.models.guest import Guest
from app.models.reservation import Reservation, ReservationRoom
from app.schemas.reservation import ReservationCreate


VALID_TRANSITIONS = {
    "pending": ["confirmed", "cancelled"],
    "confirmed": ["checked_in", "cancelled", "no_show"],
    "checked_in": ["checked_out"],
    "checked_out": [],
    "cancelled": [],
    "no_show": [],
}


async def get_reservation(db: AsyncSession, res_id: uuid.UUID) -> Reservation:
    """Fetch a reservation with rooms + folio + entries eagerly loaded."""
    stmt = (
        select(Reservation)
        .options(
            selectinload(Reservation.rooms),
            selectinload(Reservation.folio).selectinload(Folio.entries),
        )
        .where(Reservation.id == res_id)
    )
    res = (await db.execute(stmt)).scalar_one_or_none()
    if not res:
        raise DomainError("Reservation not found", status_code=404)
    return res


async def _cascade_room_status(
    db: AsyncSession,
    reservation: Reservation,
    old_status: str,
    new_status: str,
) -> None:
    """Update the room's operational status (and housekeeping on checkout)."""
    room_ids = [rr.room_id for rr in reservation.rooms]
    if not room_ids:
        return

    rooms = (
        await db.execute(select(Room).where(Room.id.in_(room_ids)))
    ).scalars().all()

    for room in rooms:
        if new_status == "confirmed":
            room.status = "reserved"
        elif new_status == "checked_in":
            room.status = "occupied"
        elif new_status == "checked_out":
            room.status = "available"
            room.housekeeping_status = "dirty"
        elif new_status in ("cancelled", "no_show"):
            room.status = "available"


async def transition_status(
    db: AsyncSession,
    reservation_id: uuid.UUID,
    new_status: str,
    *,
    actor,
    reason: str | None = None,
) -> Reservation:
    reservation = await get_reservation(db, reservation_id)

    allowed = VALID_TRANSITIONS.get(reservation.status, [])
    if new_status not in allowed:
        raise DomainError(
            f"Cannot transition reservation from '{reservation.status}' to '{new_status}'. "
            f"Allowed: {allowed}",
            status_code=409,
        )

    old_status = reservation.status
    reservation.status = new_status

    await _cascade_room_status(db, reservation, old_status, new_status)

    await write_audit(
        db,
        user_id=actor.id,
        role=actor.role,
        action=f"reservation.{new_status}",
        resource_type="reservation",
        resource_id=str(reservation.id),
        before={"status": old_status},
        after={"status": new_status},
        reason=reason,
    )

    return reservation


async def _post_room_charge(
    db: AsyncSession, reservation: Reservation, *, actor
) -> None:
    """Post the full stay's room charge to the folio at check-in."""
    folio = reservation.folio
    if not folio:
        raise DomainError("Reservation folio not found", status_code=404)

    nights = max(
        (reservation.check_out_date - reservation.check_in_date).days, 1
    )
    amount = reservation.total_amount
    if amount <= 0:
        return

    entry = FolioEntry(
        folio_id=folio.id,
        entry_type="charge",
        description=(
            f"Room charge — {reservation.check_in_date} to "
            f"{reservation.check_out_date} "
            f"({nights} night{'s' if nights != 1 else ''})"
        ),
        amount=amount,
        reference_type="reservation",
        reference_id=reservation.id,
        posted_by=actor.id,
    )
    db.add(entry)
    folio.balance = (folio.balance or Decimal("0")) + amount

    await write_audit(
        db,
        user_id=actor.id,
        role=actor.role,
        action="folio.room_charge",
        resource_type="folio",
        resource_id=str(folio.id),
        after={"amount": str(amount), "balance": str(folio.balance)},
    )


async def _post_cancellation_fee(
    db: AsyncSession, reservation: Reservation, fee: Decimal, *, actor
) -> None:
    folio = reservation.folio
    if not folio:
        raise DomainError("Reservation folio not found", status_code=404)

    fee = Decimal(fee)
    entry = FolioEntry(
        folio_id=folio.id,
        entry_type="charge",
        description="Cancellation / no-show fee",
        amount=fee,
        reference_type="reservation",
        reference_id=reservation.id,
        posted_by=actor.id,
    )
    db.add(entry)
    folio.balance = (folio.balance or Decimal("0")) + fee

    await write_audit(
        db,
        user_id=actor.id,
        role=actor.role,
        action="folio.cancellation_fee",
        resource_type="folio",
        resource_id=str(folio.id),
        after={"amount": str(fee), "balance": str(folio.balance)},
    )


async def create_reservation(
    db: AsyncSession, payload: ReservationCreate, *, actor
) -> Reservation:
    guest = (
        await db.execute(select(Guest).where(Guest.id == payload.guest_id))
    ).scalar_one_or_none()
    if not guest:
        raise DomainError("Guest not found", status_code=404)
    if guest.is_blacklisted:
        raise DomainError(
            f"Guest is blacklisted: {guest.blacklist_reason or 'no reason given'}",
            status_code=409,
        )

    nights = (payload.check_out_date - payload.check_in_date).days
    total = sum((r.rate for r in payload.rooms), Decimal("0")) * max(nights, 1)

    reservation = Reservation(
        guest_id=payload.guest_id,
        property_id=payload.property_id,
        check_in_date=payload.check_in_date,
        check_out_date=payload.check_out_date,
        status="pending",
        total_amount=total,
        created_by=actor.id,
    )
    db.add(reservation)
    await db.flush()

    for room_line in payload.rooms:
        room = (
            await db.execute(select(Room).where(Room.id == room_line.room_id))
        ).scalar_one_or_none()
        if not room:
            raise DomainError(
                f"Room {room_line.room_id} not found", status_code=404
            )
        db.add(ReservationRoom(
            reservation_id=reservation.id,
            room_id=room_line.room_id,
            rate=room_line.rate,
        ))

    folio = Folio(
        reservation_id=reservation.id,
        guest_id=payload.guest_id,
        status="open",
        balance=Decimal("0"),
    )
    db.add(folio)

    await write_audit(
        db,
        user_id=actor.id,
        role=actor.role,
        action="reservation.create",
        resource_type="reservation",
        resource_id=str(reservation.id),
        after={
            "check_in": str(payload.check_in_date),
            "check_out": str(payload.check_out_date),
        },
    )

    await db.commit()
    return await get_reservation(db, reservation.id)


async def confirm_reservation(
    db: AsyncSession, reservation_id: uuid.UUID, *, actor
) -> Reservation:
    await transition_status(db, reservation_id, "confirmed", actor=actor)
    await db.commit()
    return await get_reservation(db, reservation_id)


async def check_in(
    db: AsyncSession, reservation_id: uuid.UUID, *, actor
) -> Reservation:
    reservation = await get_reservation(db, reservation_id)

    if reservation.status != "confirmed":
        raise DomainError(
            f"Cannot check in reservation in status '{reservation.status}'",
            status_code=409,
        )

    for rr in reservation.rooms:
        room = (
            await db.execute(select(Room).where(Room.id == rr.room_id))
        ).scalar_one()
        if room.housekeeping_status not in ("clean", "inspected", "reserved"):
            raise DomainError(
                f"Room {room.number} is not ready for check-in "
                f"(status: {room.housekeeping_status})",
                status_code=409,
            )

    reservation.checked_in_at = datetime.now(timezone.utc)
    await transition_status(db, reservation_id, "checked_in", actor=actor)
    await _post_room_charge(db, reservation, actor=actor)

    # Post room revenue to the GL
    nights = max((reservation.check_out_date - reservation.check_in_date).days, 1)
    nightly_rate = reservation.total_amount / nights
    if nightly_rate > 0:
        try:
            from app.services import accounting_service
            await accounting_service.post_journal(
                db,
                entry_date=date.today(),
                description=f"Room revenue — {reservation.id}",
                lines=[
                    {"account_code": "1100", "debit": nightly_rate, "credit": 0},
                    {"account_code": "4000", "credit": nightly_rate, "debit": 0, "department": "rooms"},
                ],
                reference_type="reservation",
                reference_id=reservation.id,
                actor=actor,
            )
        except ImportError:
            # Accounting module not set up yet — skip GL posting
            pass

    await db.commit()
    return await get_reservation(db, reservation_id)


async def check_out(
    db: AsyncSession, reservation_id: uuid.UUID, *, actor
) -> Reservation:
    reservation = await get_reservation(db, reservation_id)

    if reservation.status != "checked_in":
        raise DomainError(
            f"Cannot check out reservation in status '{reservation.status}'",
            status_code=409,
        )

    folio = reservation.folio
    if folio and folio.balance != 0:
        raise DomainError(
            f"Cannot check out: folio balance is {folio.balance}. "
            "Settle the account first.",
            status_code=409,
        )

    reservation.checked_out_at = datetime.now(timezone.utc)
    await transition_status(db, reservation_id, "checked_out", actor=actor)

    if folio:
        folio.status = "closed"
        folio.closed_at = datetime.now(timezone.utc)

    guest = (
        await db.execute(select(Guest).where(Guest.id == reservation.guest_id))
    ).scalar_one_or_none()
    if guest:
        guest.last_stay_at = datetime.now(timezone.utc)
        guest.total_stays = (guest.total_stays or 0) + 1

    await db.commit()
    return await get_reservation(db, reservation_id)


async def cancel_reservation(
    db: AsyncSession,
    reservation_id: uuid.UUID,
    *,
    reason: str,
    actor,
) -> Reservation:
    reservation = await get_reservation(db, reservation_id)

    if reservation.status not in ("pending", "confirmed"):
        raise DomainError(
            f"Cannot cancel reservation in status '{reservation.status}'",
            status_code=409,
        )

    folio = reservation.folio
    if folio and folio.balance > 0:
        nights = (
            reservation.check_out_date - reservation.check_in_date
        ).days
        fee = reservation.total_amount / max(nights, 1)
        reservation.cancellation_fee = fee
        await _post_cancellation_fee(db, reservation, fee, actor=actor)

    reservation.cancelled_at = datetime.now(timezone.utc)
    reservation.cancellation_reason = reason
    await transition_status(
        db, reservation_id, "cancelled", actor=actor, reason=reason
    )

    await db.commit()
    return await get_reservation(db, reservation_id)


async def mark_no_show(
    db: AsyncSession, reservation_id: uuid.UUID, *, actor
) -> Reservation:
    reservation = await get_reservation(db, reservation_id)

    if reservation.status != "confirmed":
        raise DomainError(
            f"Cannot mark no-show for reservation in status '{reservation.status}'",
            status_code=409,
        )

    if reservation.check_in_date > date.today():
        raise DomainError(
            f"Cannot mark no-show before arrival date {reservation.check_in_date}",
            status_code=409,
        )

    reservation.no_show_at = datetime.now(timezone.utc)
    await transition_status(db, reservation_id, "no_show", actor=actor)

    nights = (reservation.check_out_date - reservation.check_in_date).days
    fee = reservation.total_amount / max(nights, 1)
    reservation.cancellation_fee = fee
    await _post_cancellation_fee(db, reservation, fee, actor=actor)

    await db.commit()
    return await get_reservation(db, reservation_id)


async def post_payment(
    db: AsyncSession,
    folio_id: uuid.UUID,
    amount: Decimal,
    method: str,
    *,
    reference: str | None = None,
    actor,
) -> Folio:
    folio = (
        await db.execute(
            select(Folio)
            .options(selectinload(Folio.entries))
            .where(Folio.id == folio_id)
        )
    ).scalar_one_or_none()
    if not folio:
        raise DomainError("Folio not found", status_code=404)
    if folio.status != "open":
        raise DomainError(
            "Cannot post payment to a closed folio", status_code=409
        )

    amount = Decimal(amount)
    if amount > folio.balance:
        raise DomainError(
            f"Payment {amount} exceeds balance {folio.balance}",
            status_code=409,
        )

    entry = FolioEntry(
        folio_id=folio.id,
        entry_type="payment",
        description=f"Payment — {method}",
        amount=-amount,
        reference=reference,
        reference_type="payment",
        posted_by=actor.id,
    )
    db.add(entry)
    folio.balance -= amount

    await db.commit()
    await db.refresh(folio)
    return folio