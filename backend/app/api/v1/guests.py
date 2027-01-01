import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.audit import write_audit
from app.core.permissions import require
from app.db.session import get_db
from app.models.guest import Guest
from app.models.reservation import Reservation
from app.schemas.guest import (
    GuestBlacklistUpdate,
    GuestCreate,
    GuestRead,
    GuestStaySummary,
    GuestUpdate,
)

router = APIRouter(prefix="/guests", tags=["guests"])


@router.get("", response_model=list[GuestRead])
async def list_guests(
    property_id: uuid.UUID,
    include_blacklisted: bool = False,
    db: AsyncSession = Depends(get_db),
    _=Depends(require("guest", "read")),
):
    stmt = select(Guest).where(Guest.property_id == property_id)
    if not include_blacklisted:
        stmt = stmt.where(Guest.is_blacklisted == False)
    stmt = stmt.order_by(Guest.full_name)
    return (await db.execute(stmt)).scalars().all()


@router.get("/{guest_id}", response_model=GuestRead)
async def get_guest(
    guest_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    _=Depends(require("guest", "read")),
):
    guest = (await db.execute(select(Guest).where(Guest.id == guest_id))).scalar_one_or_none()
    if not guest:
        raise HTTPException(status_code=404, detail="Guest not found")
    return guest


@router.post("", response_model=GuestRead, status_code=201)
async def create_guest(
    payload: GuestCreate,
    db: AsyncSession = Depends(get_db),
    actor=Depends(require("guest", "manage")),
):
    guest = Guest(**payload.model_dump(), created_by=actor.id)
    db.add(guest)
    await db.commit()
    await db.refresh(guest)
    return guest


@router.patch("/{guest_id}", response_model=GuestRead)
async def update_guest(
    guest_id: uuid.UUID,
    payload: GuestUpdate,
    db: AsyncSession = Depends(get_db),
    _=Depends(require("guest", "manage")),
):
    guest = (await db.execute(select(Guest).where(Guest.id == guest_id))).scalar_one_or_none()
    if not guest:
        raise HTTPException(status_code=404, detail="Guest not found")
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(guest, field, value)
    await db.commit()
    await db.refresh(guest)
    return guest


@router.patch("/{guest_id}/blacklist", response_model=GuestRead)
async def set_blacklist(
    guest_id: uuid.UUID,
    payload: GuestBlacklistUpdate,
    db: AsyncSession = Depends(get_db),
    actor=Depends(require("guest", "manage")),
):
    guest = (await db.execute(select(Guest).where(Guest.id == guest_id))).scalar_one_or_none()
    if not guest:
        raise HTTPException(status_code=404, detail="Guest not found")

    old = guest.is_blacklisted
    guest.is_blacklisted = payload.is_blacklisted
    if payload.is_blacklisted:
        guest.blacklist_reason = payload.reason
        guest.blacklisted_at = datetime.now(timezone.utc)
    else:
        guest.blacklist_reason = None
        guest.blacklisted_at = None

    await write_audit(
        db,
        user_id=actor.id,
        role=actor.role,
        action="guest.blacklist",
        resource_type="guest",
        resource_id=str(guest.id),
        before={"is_blacklisted": old},
        after={"is_blacklisted": payload.is_blacklisted},
        reason=payload.reason,
    )
    await db.commit()
    await db.refresh(guest)
    return guest


@router.get("/{guest_id}/stays", response_model=list[GuestStaySummary])
async def guest_stays(
    guest_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    _=Depends(require("guest", "read")),
):
    rows = (await db.execute(
        select(Reservation)
        .where(Reservation.guest_id == guest_id)
        .order_by(Reservation.check_in_date.desc())
    )).scalars().all()
    return [
        GuestStaySummary(
            reservation_id=r.id,
            check_in_date=r.check_in_date,
            check_out_date=r.check_out_date,
            status=r.status,
            total_amount=str(r.total_amount),
        )
        for r in rows
    ]


@router.delete("/{guest_id}", status_code=204)
async def anonymise_guest(
    guest_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    actor=Depends(require("guest", "manage")),
):
    """GDPR-style anonymisation — scrubs PII while keeping the row for financial history."""
    guest = (await db.execute(select(Guest).where(Guest.id == guest_id))).scalar_one_or_none()
    if not guest:
        raise HTTPException(status_code=404, detail="Guest not found")

    guest.full_name = "Anonymised Guest"
    guest.email = None
    guest.phone = None
    guest.id_type = None
    guest.id_number = None
    guest.nationality = None
    guest.date_of_birth = None
    guest.address = None
    guest.preferences = None
    guest.anonymised_at = datetime.now(timezone.utc)

    await write_audit(
        db,
        user_id=actor.id,
        role=actor.role,
        action="guest.anonymise",
        resource_type="guest",
        resource_id=str(guest.id),
        after={"anonymised_at": str(guest.anonymised_at)},
    )
    await db.commit()