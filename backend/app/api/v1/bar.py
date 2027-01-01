import uuid

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.permissions import require
from app.db.session import get_db
from app.schemas.bar import (
    BarBottleRead,
    BarSummary,
    CloseBottleIn,
    OpenBottleIn,
    OpenBottleWithItem,
    PourIn,
)
from app.services import bar_service

router = APIRouter(prefix="/bar", tags=["bar"])


@router.get("/bottles", response_model=list[OpenBottleWithItem])
async def list_open_bottles(
    store_id: uuid.UUID = Query(...),
    db: AsyncSession = Depends(get_db),
    _=Depends(require("inventory", "read")),
):
    return await bar_service.list_open_bottles(db, store_id)


@router.post("/bottles/open", response_model=BarBottleRead, status_code=201)
async def open_bottle(
    payload: OpenBottleIn,
    db: AsyncSession = Depends(get_db),
    actor=Depends(require("inventory", "manage")),
):
    return await bar_service.open_bottle(
        db, payload.stock_item_id, payload.store_id, actor=actor
    )


@router.post("/bottles/{bottle_id}/pour", response_model=BarBottleRead)
async def pour(
    bottle_id: uuid.UUID,
    payload: PourIn,
    db: AsyncSession = Depends(get_db),
    actor=Depends(require("inventory", "manage")),
):
    return await bar_service.pour_shot(
        db,
        bottle_id,
        payload.ml,
        actor=actor,
        reference_id=payload.reference_id,
    )


@router.post("/bottles/{bottle_id}/close", response_model=BarBottleRead)
async def close_bottle(
    bottle_id: uuid.UUID,
    payload: CloseBottleIn,
    db: AsyncSession = Depends(get_db),
    actor=Depends(require("inventory", "manage")),
):
    return await bar_service.close_bottle(
        db,
        bottle_id,
        reason=payload.reason,
        actor=actor,
        discarded_ml=payload.discarded_ml,
    )


@router.get("/expiry-alerts", response_model=list[OpenBottleWithItem])
async def expiry_alerts(
    store_id: uuid.UUID = Query(...),
    db: AsyncSession = Depends(get_db),
    _=Depends(require("inventory", "read")),
):
    return await bar_service.expiry_alerts(db, store_id)


@router.get("/summary", response_model=BarSummary)
async def bar_summary(
    store_id: uuid.UUID = Query(...),
    db: AsyncSession = Depends(get_db),
    _=Depends(require("inventory", "read")),
):
    return await bar_service.bar_summary(db, store_id)