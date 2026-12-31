import uuid

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.permissions import require
from app.db.session import get_db
from app.schemas.reservation import ReservationCreate, ReservationRead
from app.services import reservation_service as svc
from sqlalchemy import select
from sqlalchemy.orm import selectinload
from app.models.reservation import Reservation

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


@router.get("", response_model=list[ReservationRead])
async def list_reservations(
    db: AsyncSession = Depends(get_db),
    _=Depends(require("reservation", "read")),
):
    stmt = select(Reservation).options(selectinload(Reservation.rooms)).order_by(
        Reservation.check_in_date.desc()
    )
    return (await db.execute(stmt)).scalars().all()