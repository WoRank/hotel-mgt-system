# app/api/v1/properties.py
import uuid
from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from app.core.permissions import require
from app.db.session import get_db
from app.models.property import Property

router = APIRouter(prefix="/properties", tags=["properties"])

class PropertyCreate(BaseModel):
    name: str
    currency: str = "GHS"

class PropertyRead(BaseModel):
    id: uuid.UUID
    name: str
    currency: str
    model_config = {"from_attributes": True}

@router.post("", response_model=PropertyRead, status_code=201)
async def create_property(
    payload: PropertyCreate,
    db: AsyncSession = Depends(get_db),
    _=Depends(require("property", "manage")),
):
    p = Property(**payload.model_dump())
    db.add(p)
    await db.commit()
    await db.refresh(p)
    return p

@router.get("", response_model=list[PropertyRead])
async def list_properties(db: AsyncSession = Depends(get_db), _=Depends(require("property", "manage"))):
    return (await db.execute(select(Property))).scalars().all()