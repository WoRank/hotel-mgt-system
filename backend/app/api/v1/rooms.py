from fastapi import APIRouter, Depends
from sqlalchemy import String, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import mapped_column

from app.api.deps import get_current_user
from app.core.audit import write_audit
from app.core.permissions import require
from app.db.session import get_db
from app.models.property import Room, RoomType, TaxRule
from app.schemas.property import RoomCreate, RoomRead, RoomTypeCreate, TaxRuleCreate

router = APIRouter(tags=["rooms"])


@router.post("/room-types", status_code=201)
async def create_room_type(
    payload: RoomTypeCreate,
    db: AsyncSession = Depends(get_db),
    actor=Depends(require("room", "manage")),
):
    rt = RoomType(**payload.model_dump())
    db.add(rt)
    await db.commit()
    await db.refresh(rt)
    return {"id": rt.id, "name": rt.name, "base_rate": rt.base_rate}


@router.post("/rooms", response_model=RoomRead, status_code=201)
async def create_room(
    payload: RoomCreate,
    db: AsyncSession = Depends(get_db),
    actor=Depends(require("room", "manage")),
):
    room = Room(**payload.model_dump())
    db.add(room)
    await write_audit(
        db, user_id=actor.id, role=actor.role,
        action="room.create", resource_type="room",
        resource_id=str(room.id), after={"number": payload.number},
    )
    await db.commit()
    await db.refresh(room)
    return room


@router.get("/rooms", response_model=list[RoomRead])
async def list_rooms(db: AsyncSession = Depends(get_db), _=Depends(require("room", "read"))):
    return (await db.execute(select(Room))).scalars().all()


@router.post("/tax-rules", status_code=201)
async def create_tax_rule(
    payload: TaxRuleCreate,
    db: AsyncSession = Depends(get_db),
    actor=Depends(require("property", "manage")),
):
    rule = TaxRule(**payload.model_dump())
    db.add(rule)
    await db.commit()
    await db.refresh(rule)
    return {"id": rule.id, "name": rule.name, "rate": rule.rate}
# On Room model:
housekeeping_status = mapped_column(String(20), nullable=False, default="clean")
# clean | dirty | cleaning | inspected | occupied | out_of_order