import uuid

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.permissions import require
from app.db.session import get_db
from app.models.pos import CashierShift
from app.schemas.shift import ShiftClose, ShiftOpen, ShiftRead, ShiftSummary
from app.services import shift_service

router = APIRouter(prefix="/shifts", tags=["shifts"])


@router.get("", response_model=list[ShiftRead])
async def list_shifts(
    outlet_id: uuid.UUID | None = None,
    cashier_id: uuid.UUID | None = None,
    db: AsyncSession = Depends(get_db),
    _=Depends(require("pos", "sale")),
):
    stmt = select(CashierShift)
    if outlet_id:
        stmt = stmt.where(CashierShift.outlet_id == outlet_id)
    if cashier_id:
        stmt = stmt.where(CashierShift.cashier_id == cashier_id)
    stmt = stmt.order_by(CashierShift.opened_at.desc()).limit(100)
    return (await db.execute(stmt)).scalars().all()


@router.get("/current", response_model=ShiftRead | None)
async def current_shift(
    outlet_id: uuid.UUID = Query(...),
    db: AsyncSession = Depends(get_db),
    actor=Depends(require("pos", "sale")),
):
    """Returns THIS cashier's open shift at the outlet (or null)."""
    return await shift_service.get_current_shift(db, outlet_id, actor.id)


@router.post("/open", response_model=ShiftRead, status_code=201)
async def open_shift(
    payload: ShiftOpen,
    db: AsyncSession = Depends(get_db),
    actor=Depends(require("pos", "sale")),
):
    return await shift_service.open_shift(db, payload, actor=actor)


@router.post("/{shift_id}/close", response_model=ShiftRead)
async def close_shift(
    shift_id: uuid.UUID,
    payload: ShiftClose,
    db: AsyncSession = Depends(get_db),
    actor=Depends(require("pos", "sale")),
):
    return await shift_service.close_shift(db, shift_id, payload, actor=actor)


@router.get("/{shift_id}/summary", response_model=ShiftSummary)
async def shift_summary(
    shift_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    _=Depends(require("pos", "sale")),
):
    shift = await shift_service.get_shift(db, shift_id)
    data = await shift_service.shift_summary(db, shift)
    return data