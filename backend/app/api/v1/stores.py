import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.permissions import require
from app.db.session import get_db
from app.models.property import Store
from app.schemas.store import StoreCreate, StoreRead, StoreUpdate

router = APIRouter(prefix="/stores", tags=["stores"])


@router.get("", response_model=list[StoreRead])
async def list_stores(
    property_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    _=Depends(require("property", "manage")),
):
    return (await db.execute(
        select(Store).where(Store.property_id == property_id).order_by(Store.name)
    )).scalars().all()


@router.get("/{store_id}", response_model=StoreRead)
async def get_store(
    store_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    _=Depends(require("property", "manage")),
):
    store = (await db.execute(select(Store).where(Store.id == store_id))).scalar_one_or_none()
    if not store:
        raise HTTPException(status_code=404, detail="Store not found")
    return store


@router.post("", response_model=StoreRead, status_code=201)
async def create_store(
    payload: StoreCreate,
    db: AsyncSession = Depends(get_db),
    _=Depends(require("property", "manage")),
):
    store = Store(**payload.model_dump())
    db.add(store)
    await db.commit()
    await db.refresh(store)
    return store


@router.patch("/{store_id}", response_model=StoreRead)
async def update_store(
    store_id: uuid.UUID,
    payload: StoreUpdate,
    db: AsyncSession = Depends(get_db),
    _=Depends(require("property", "manage")),
):
    store = (await db.execute(select(Store).where(Store.id == store_id))).scalar_one_or_none()
    if not store:
        raise HTTPException(status_code=404, detail="Store not found")
    data = payload.model_dump(exclude_unset=True)
    for field, value in data.items():
        setattr(store, field, value)
    await db.commit()
    await db.refresh(store)
    return store