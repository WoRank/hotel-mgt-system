import uuid

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.permissions import require
from app.schemas.folio import FolioRead, FolioPaymentCreate
from app.db.session import get_db

try:
    from importlib import import_module

    folio_schema = import_module("app.schemas.folio")
    FolioPaymentCreate = folio_schema.FolioPaymentCreate
    FolioRead = folio_schema.FolioRead
except ImportError:
    from decimal import Decimal
    from typing import Any

    from pydantic import BaseModel

    class FolioPaymentCreate(BaseModel):
        amount: Decimal
        method: str

    FolioRead = Any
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
    reason: str,
    db: AsyncSession = Depends(get_db),
    actor=Depends(require("reservation", "cancel")),
):
    return await svc.cancel_reservation(db, res_id, reason=reason, actor=actor)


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

@router.post("", response_model=ReservationRead, status_code=201)
async def create_reservation(
    payload: ReservationCreate,
    db: AsyncSession = Depends(get_db),
    actor=Depends(require("reservation", "create")),
):
    return await svc.create_reservation(db, payload, actor=actor)


@router.post("/{res_id}/confirm", response_model=ReservationRead)
async def confirm_reservation(
    res_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    actor=Depends(require("reservation", "create")),
):
    return await svc.confirm_reservation(db, res_id, actor=actor)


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


@router.post("/{res_id}/cancel", response_model=ReservationRead)
async def cancel_reservation(
    res_id: uuid.UUID,
    reason: str = Query(...),
    db: AsyncSession = Depends(get_db),
    actor=Depends(require("reservation", "cancel")),
):
    return await svc.cancel_reservation(db, res_id, reason=reason, actor=actor)


@router.post("/{res_id}/no-show", response_model=ReservationRead)
async def mark_no_show(
    res_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    actor=Depends(require("reservation", "cancel")),
):
    return await svc.mark_no_show(db, res_id, actor=actor)


@router.get("/{res_id}/folio", response_model=FolioRead)
async def get_folio(
    res_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    actor=Depends(require("reservation", "read")),
):
    reservation = await svc.get_reservation(db, res_id)
    if not reservation.folio:
        raise HTTPException(status_code=404, detail="Folio not found")
    return reservation.folio
@router.post("/{res_id}/folio/payments", response_model=FolioRead)
async def post_folio_payment(
    res_id: uuid.UUID,
    payload: FolioPaymentCreate,
    db: AsyncSession = Depends(get_db),
    actor=Depends(require("reservation", "read")),
):
    reservation = await svc.get_reservation(db, res_id)
    if not reservation.folio:
        raise HTTPException(status_code=404, detail="Folio not found")
    return await svc.post_payment(
        db,
        reservation.folio.id,
        payload.amount,
        payload.method,
        reference=payload.reference,
        actor=actor,
    )