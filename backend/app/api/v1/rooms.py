import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.permissions import require
from app.db.session import get_db
from app.models.property import Room, RoomType
from app.schemas.property import RoomCreate, RoomRead, RoomTypeRead, RoomUpdate

router = APIRouter(prefix="/rooms", tags=["rooms"])


@router.get("", response_model=list[RoomRead])
async def list_rooms(
    property_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    _=Depends(require("room", "read")),
):
    return (await db.execute(
        select(Room).where(Room.property_id == property_id).order_by(Room.number)
    )).scalars().all()


@router.get("/{room_id}", response_model=RoomRead)
async def get_room(
    room_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    _=Depends(require("room", "read")),
):
    room = (await db.execute(select(Room).where(Room.id == room_id))).scalar_one_or_none()
    if not room:
        raise HTTPException(status_code=404, detail="Room not found")
    return room


@router.post("", response_model=RoomRead, status_code=201)
async def create_room(
    payload: RoomCreate,
    db: AsyncSession = Depends(get_db),
    _=Depends(require("room", "manage")),
):
    # Duplicate room number check → 409 (belt-and-braces with the unique constraint)
    dup = (await db.execute(
        select(Room).where(
            Room.property_id == payload.property_id,
            Room.number == payload.number,
        )
    )).scalar_one_or_none()
    if dup:
        raise HTTPException(
            status_code=409,
            detail=f"Room number '{payload.number}' already exists in this property",
        )

    # Validate room_type belongs to the same property
    rt = (await db.execute(
        select(RoomType).where(
            RoomType.id == payload.room_type_id,
            RoomType.property_id == payload.property_id,
        )
    )).scalar_one_or_none()
    if not rt:
        raise HTTPException(
            status_code=400,
            detail="Room type not found for this property",
        )

    room = Room(**payload.model_dump())
    db.add(room)
    await db.commit()
    await db.refresh(room)
    return room


@router.patch("/{room_id}", response_model=RoomRead)
async def update_room(
    room_id: uuid.UUID,
    payload: RoomUpdate,
    db: AsyncSession = Depends(get_db),
    _=Depends(require("room", "manage")),
):
    room = (await db.execute(select(Room).where(Room.id == room_id))).scalar_one_or_none()
    if not room:
        raise HTTPException(status_code=404, detail="Room not found")

    data = payload.model_dump(exclude_unset=True)

    if "number" in data and data["number"] != room.number:
        dup = (await db.execute(
            select(Room).where(
                Room.property_id == room.property_id,
                Room.number == data["number"],
            )
        )).scalar_one_or_none()
        if dup:
            raise HTTPException(
                status_code=409,
                detail=f"Room number '{data['number']}' already exists in this property",
            )

    if "room_type_id" in data:
        rt = (await db.execute(
            select(RoomType).where(
                RoomType.id == data["room_type_id"],
                RoomType.property_id == room.property_id,
            )
        )).scalar_one_or_none()
        if not rt:
            raise HTTPException(
                status_code=400,
                detail="Room type not found for this property",
            )

    for field, value in data.items():
        setattr(room, field, value)
    await db.commit()
    await db.refresh(room)
    return room


@router.delete("/{room_id}", status_code=204)
async def delete_room(
    room_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    _=Depends(require("room", "manage")),
):
    room = (await db.execute(select(Room).where(Room.id == room_id))).scalar_one_or_none()
    if not room:
        raise HTTPException(status_code=404, detail="Room not found")

    if room.status == "occupied":
        raise HTTPException(
            status_code=409,
            detail="Cannot delete an occupied room",
        )

    # Block deletion when active reservations exist for this room
    from app.models.reservation import Reservation, ReservationRoom

    active = (await db.execute(
        select(Reservation.id)
        .join(ReservationRoom, ReservationRoom.reservation_id == Reservation.id)
        .where(
            ReservationRoom.room_id == room.id,
            Reservation.status.in_(["pending", "confirmed", "checked_in"]),
        )
        .limit(1)
    )).scalar_one_or_none()
    if active:
        raise HTTPException(
            status_code=409,
            detail="Room has active reservations. Cancel or check out first.",
        )

    await db.delete(room)
    await db.commit()