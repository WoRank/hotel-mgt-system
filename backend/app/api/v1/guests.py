from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.permissions import require
from app.db.session import get_db
from app.models.guest import Guest
from app.schemas.guest import GuestCreate, GuestRead

router = APIRouter(prefix="/guests", tags=["guests"])


@router.post("", response_model=GuestRead, status_code=201)
async def create_guest(
    payload: GuestCreate,
    db: AsyncSession = Depends(get_db),
    _=Depends(require("guest", "manage")),
):
    guest = Guest(**payload.model_dump())
    db.add(guest)
    await db.commit()
    await db.refresh(guest)
    return guest


@router.get("", response_model=list[GuestRead])
async def list_guests(db: AsyncSession = Depends(get_db), _=Depends(require("guest", "read"))):
    return (await db.execute(select(Guest))).scalars().all()