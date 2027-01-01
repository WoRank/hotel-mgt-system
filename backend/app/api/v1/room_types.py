import uuid

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.permissions import require
from app.db.session import get_db
from app.models.property import RoomType
from app.schemas.property import RoomTypeRead

router = APIRouter(prefix="/room-types", tags=["room-types"])


@router.get("", response_model=list[RoomTypeRead])
async def list_room_types(
    property_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    _=Depends(require("room", "read")),
):
    return (await db.execute(
        select(RoomType)
        .where(RoomType.property_id == property_id)
        .order_by(RoomType.name)
    )).scalars().all()