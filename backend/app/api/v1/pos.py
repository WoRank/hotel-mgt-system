import uuid

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.permissions import require
from app.db.session import get_db
from app.models.pos import MenuCategory, MenuItem, PosOrder
from app.schemas.pos import (
    MenuCategoryRead,
    MenuItemRead,
    OrderCreate,
    OrderRead,
    PaymentCreate,
)
from app.services import pos_service

router = APIRouter(prefix="/pos", tags=["pos"])


# ---- Menu ----

@router.get("/menu-categories", response_model=list[MenuCategoryRead])
async def list_menu_categories(
    outlet_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    _=Depends(require("pos", "sale")),
):
    return (
        await db.execute(
            select(MenuCategory)
            .where(MenuCategory.outlet_id == outlet_id)
            .order_by(MenuCategory.sort_order)
        )
    ).scalars().all()


@router.get("/menu-items", response_model=list[MenuItemRead])
async def list_menu_items(
    outlet_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    _=Depends(require("pos", "sale")),
):
    return (
        await db.execute(
            select(MenuItem).where(
                MenuItem.outlet_id == outlet_id,
                MenuItem.is_active == True,
            )
        )
    ).scalars().all()


# ---- Orders ----

@router.post("/orders", response_model=OrderRead, status_code=201)
async def create_order(
    payload: OrderCreate,
    db: AsyncSession = Depends(get_db),
    actor=Depends(require("pos", "sale")),
):
    return await pos_service.create_order(db, payload, actor=actor)


@router.get("/orders", response_model=list[OrderRead])
async def list_orders(
    outlet_id: uuid.UUID | None = None,
    status: str | None = None,
    db: AsyncSession = Depends(get_db),
    _=Depends(require("pos", "sale")),
):
    stmt = select(PosOrder).options(
        selectinload(PosOrder.lines),
        selectinload(PosOrder.payments),
    )
    if outlet_id:
        stmt = stmt.where(PosOrder.outlet_id == outlet_id)
    if status:
        stmt = stmt.where(PosOrder.status == status)
    stmt = stmt.order_by(PosOrder.created_at.desc())
    return (await db.execute(stmt)).scalars().all()


@router.get("/orders/{order_id}", response_model=OrderRead)
async def get_order(
    order_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    _=Depends(require("pos", "sale")),
):
    return await pos_service.get_order(db, order_id)


@router.post("/orders/{order_id}/confirm", response_model=OrderRead)
async def confirm_order(
    order_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    actor=Depends(require("pos", "sale")),
):
    return await pos_service.confirm_order(db, order_id, actor=actor)


@router.post("/orders/{order_id}/payments", response_model=OrderRead)
async def add_payment(
    order_id: uuid.UUID,
    payload: PaymentCreate,
    db: AsyncSession = Depends(get_db),
    actor=Depends(require("pos", "sale")),
):
    return await pos_service.add_payment(db, order_id, payload, actor=actor)


@router.post("/orders/{order_id}/void", response_model=OrderRead)
async def void_order(
    order_id: uuid.UUID,
    reason: str,
    db: AsyncSession = Depends(get_db),
    actor=Depends(require("pos", "void")),
):
    return await pos_service.void_order(db, order_id, reason=reason, actor=actor)