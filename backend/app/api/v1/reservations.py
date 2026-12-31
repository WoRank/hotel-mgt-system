import uuid

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.permissions import require
from app.db.session import get_db
from app.schemas.reservation import ReservationCreate, ReservationRead
from app.services import reservation_service as svc

router = APIRouter(prefix="/reservations", tags=["reservations"])


@router.post("", response_model=ReservationRead, status_code=201)
async def create_reservation(
    payload: ReservationCreate,
    db: AsyncSession = Depends(get_db),
    actor=Depends(require("reservation", "create")),
):
    return await svc.create_reservation(db, payload, actor=actor)


@router.get("/{res_id}", response_model=ReservationRead)
async def get_reservation(
    res_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    _=Depends(require("reservation", "read")),
):
    return await svc.get_reservation(db, res_id)


@router.post("/{res_id}/cancel", response_model=ReservationRead)
async def cancel(
    res_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    actor=Depends(require("reservation", "cancel")),
):
    return await svc.cancel_reservation(db, res_id, actor=actor)


@router.post("/{res_id}/check-in", response_model=ReservationRead)
async def check_in(
    res_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    actor=Depends(require("checkin", "execute")),
):
    return await svc.check_in(db, res_id, actor=actor)


@router.post("/{res_id}/check-out", response_model=ReservationRead)
async def check_out(
    res_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    actor=Depends(require("checkout", "execute")),
):
    return await svc.check_out(db, res_id, actor=actor)