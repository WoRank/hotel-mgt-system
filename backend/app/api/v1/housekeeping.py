import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.audit import write_audit
from app.core.permissions import require
from app.db.session import get_db
from app.models.housekeeping import HousekeepingRecord
from app.models.property import Room
from app.schemas.housekeeping import HousekeepingRecordRead, HousekeepingUpdate

router = APIRouter(prefix="/housekeeping", tags=["housekeeping"])

# Valid transitions — housekeeping can only move forward through the
# cleaning flow, or jump to a blocking state.
VALID_HOUSEKEEPING_TRANSITIONS = {
    "dirty": ["cleaning", "clean", "out_of_order", "out_of_service"],
    "cleaning": ["clean", "dirty", "out_of_order"],
    "clean": ["inspected", "dirty", "out_of_order"],
    "inspected": ["dirty", "out_of_order"],
    "out_of_order": ["dirty", "clean"],
    "out_of_service": ["dirty", "clean"],
}


@router.patch("/rooms/{room_id}/status")
async def update_housekeeping_status(
    room_id: uuid.UUID,
    payload: HousekeepingUpdate,
    db: AsyncSession = Depends(get_db),
    actor=Depends(require("housekeeping", "manage")),
):
    room = (
        await db.execute(select(Room).where(Room.id == room_id))
    ).scalar_one_or_none()
    if not room:
        raise HTTPException(status_code=404, detail="Room not found")

    old_status = room.housekeeping_status
    new_status = payload.housekeeping_status

    if old_status == new_status:
        return room  # no-op

    allowed = VALID_HOUSEKEEPING_TRANSITIONS.get(old_status, [])
    if new_status not in allowed:
        raise HTTPException(
            status_code=409,
            detail=(
                f"Cannot transition housekeeping from '{old_status}' to "
                f"'{new_status}'. Allowed: {allowed}"
            ),
        )

    # Blocking states prevent check-in; guard against occupied rooms
    if new_status in ("out_of_order", "out_of_service") and room.status == "occupied":
        raise HTTPException(
            status_code=409,
            detail="Cannot take an occupied room out of order/service",
        )

    room.housekeeping_status = new_status

    record = HousekeepingRecord(
        room_id=room.id,
        from_status=old_status,
        to_status=new_status,
        changed_by=actor.id,
        notes=payload.notes,
    )
    db.add(record)

    await write_audit(
        db,
        user_id=actor.id,
        role=actor.role,
        action="room.housekeeping",
        resource_type="room",
        resource_id=str(room.id),
        before={"housekeeping_status": old_status},
        after={"housekeeping_status": new_status},
        reason=payload.notes,
    )

    await db.commit()
    await db.refresh(room)
    return room


@router.get("/rooms/{room_id}/history", response_model=list[HousekeepingRecordRead])
async def room_housekeeping_history(
    room_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    _=Depends(require("housekeeping", "read")),
):
    return (
        await db.execute(
            select(HousekeepingRecord)
            .where(HousekeepingRecord.room_id == room_id)
            .order_by(HousekeepingRecord.changed_at.desc())
        )
    ).scalars().all()