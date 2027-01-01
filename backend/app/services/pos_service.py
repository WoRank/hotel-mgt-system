import uuid
from datetime import datetime, timezone
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.audit import write_audit
from app.core.errors import DomainError
from app.models.inventory import Recipe, StockItem
from app.models.pos import (
    CashierShift,
    MenuItem,
    PosOrder,
    PosOrderLine,
    PosPayment,
)
from app.services import inventory_service, shift_service


# ---------- Shift gate ----------

async def _require_open_shift(
    db: AsyncSession, outlet_id: uuid.UUID, actor
) -> CashierShift:
    """Return the cashier's open shift at the outlet, or raise 409."""
    shift = await shift_service.get_current_shift(db, outlet_id, actor.id)
    if not shift:
        raise DomainError(
            "No open shift. Open a shift before taking POS transactions.",
            status_code=409,
        )
    return shift


# ---------- Orders ----------

async def create_order(db: AsyncSession, payload, *, actor) -> PosOrder:
    shift = await _require_open_shift(db, payload.outlet_id, actor)

    order = PosOrder(
        outlet_id=payload.outlet_id,
        order_type=payload.order_type,
        table_number=payload.table_number,
        room_id=payload.room_id,
        guest_id=payload.guest_id,
        shift_id=shift.id,
        created_by=actor.id,
    )
    db.add(order)
    await db.flush()

    for line_in in payload.lines:
        menu_item = (
            await db.execute(
                select(MenuItem).where(MenuItem.id == line_in.menu_item_id)
            )
        ).scalar_one_or_none()
        if not menu_item or not menu_item.is_active:
            raise DomainError(
                f"Menu item {line_in.menu_item_id} not found or inactive",
                status_code=404,
            )
        line_total = menu_item.price * line_in.quantity
        db.add(
            PosOrderLine(
                order_id=order.id,
                menu_item_id=line_in.menu_item_id,
                quantity=line_in.quantity,
                unit_price=menu_item.price,
                line_total=line_total,
            )
        )

    await db.flush()
    await db.commit()
    return await get_order(db, order.id)


async def get_order(db: AsyncSession, order_id: uuid.UUID) -> PosOrder:
    stmt = (
        select(PosOrder)
        .options(
            selectinload(PosOrder.lines),
            selectinload(PosOrder.payments),
        )
        .where(PosOrder.id == order_id)
    )
    order = (await db.execute(stmt)).scalar_one_or_none()
    if not order:
        raise DomainError("Order not found", status_code=404)
    return order


async def confirm_order(
    db: AsyncSession, order_id: uuid.UUID, *, actor
) -> PosOrder:
    order = await get_order(db, order_id)
    if order.status != "open":
        raise DomainError(
            f"Cannot confirm order in status '{order.status}'",
            status_code=409,
        )

    # The order's shift must still be open
    if order.shift_id:
        shift = (
            await db.execute(
                select(CashierShift).where(CashierShift.id == order.shift_id)
            )
        ).scalar_one_or_none()
        if not shift or shift.closed_at is not None:
            raise DomainError(
                "This order belongs to a closed shift and cannot be confirmed.",
                status_code=409,
            )

    subtotal = sum((line.line_total for line in order.lines), Decimal("0"))
    order.subtotal = subtotal
    order.total = subtotal - order.discount_total + order.tax_total
    order.status = "confirmed"
    order.confirmed_at = datetime.now(timezone.utc)

    # Recipe-based stock deduction (food items)
    for line in order.lines:
        await _deduct_recipe_for_line(db, line, order, actor=actor)

    # Bar auto-pour (bottle-tracked items)
    for line in order.lines:
        await _pour_for_line(db, line, order, actor=actor)

    await write_audit(
        db,
        user_id=actor.id,
        role=actor.role,
        action="pos.order.confirm",
        resource_type="pos_order",
        resource_id=str(order.id),
        after={"status": "confirmed", "total": str(order.total)},
    )
    await db.commit()
    return await get_order(db, order_id)


async def _deduct_recipe_for_line(
    db: AsyncSession, line: PosOrderLine, order: PosOrder, *, actor
) -> None:
    from app.models.property import Outlet, Store

    recipe = (
        await db.execute(
            select(Recipe)
            .options(selectinload(Recipe.lines))
            .where(
                Recipe.menu_item_id == line.menu_item_id,
                Recipe.is_active == True,
            )
        )
    ).scalar_one_or_none()
    if not recipe:
        return

    outlet = (
        await db.execute(select(Outlet).where(Outlet.id == order.outlet_id))
    ).scalar_one_or_none()
    if not outlet:
        return

    store = (
        await db.execute(
            select(Store)
            .where(Store.property_id == outlet.property_id)
            .order_by(Store.name)
        )
    ).scalars().first()
    if not store:
        return

    for recipe_line in recipe.lines:
        deduct_qty = recipe_line.quantity * line.quantity
        await inventory_service.apply_movement(
            db,
            store_id=store.id,
            stock_item_id=recipe_line.stock_item_id,
            movement_type="sale_deduction",
            quantity=-deduct_qty,
            reference_type="pos_order_line",
            reference_id=line.id,
            reason=f"Recipe deduction for order {order.id}",
            actor=actor,
        )


async def _pour_for_line(
    db: AsyncSession, line: PosOrderLine, order: PosOrder, *, actor
) -> None:
    """Auto-pour from an open bar bottle for menu items linked to a bar stock item."""
    from app.models.bar import BarBottle
    from app.models.property import Outlet, Store
    from app.services import bar_service

    # Does the menu item link to a bar stock item?
    menu_item = (
        await db.execute(
            select(MenuItem).where(MenuItem.id == line.menu_item_id)
        )
    ).scalar_one_or_none()
    if not menu_item:
        return
    stock_item_id = getattr(menu_item, "stock_item_id", None)
    if not stock_item_id:
        return

    stock_item = (
        await db.execute(
            select(StockItem).where(StockItem.id == stock_item_id)
        )
    ).scalar_one_or_none()
    if not stock_item or not stock_item.is_bar_item or not stock_item.pour_size_ml:
        return

    # Resolve the store for the outlet (same logic as recipe deduction)
    outlet = (
        await db.execute(select(Outlet).where(Outlet.id == order.outlet_id))
    ).scalar_one_or_none()
    if not outlet:
        return
    store = (
        await db.execute(
            select(Store)
            .where(Store.property_id == outlet.property_id)
            .order_by(Store.name)
        )
    ).scalars().first()
    if not store:
        return

    ml_per_shot = Decimal(stock_item.pour_size_ml)
    total_ml = ml_per_shot * line.quantity

    # Find the oldest open bottle for this item in this store
    bottle = (
        await db.execute(
            select(BarBottle)
            .where(
                BarBottle.stock_item_id == stock_item.id,
                BarBottle.store_id == store.id,
                BarBottle.status == "open",
            )
            .order_by(BarBottle.opened_at)
            .limit(1)
        )
    ).scalar_one_or_none()

    # No open bottle — open one automatically
    if not bottle:
        bottle = await bar_service.open_bottle(
            db, stock_item.id, store.id, actor=actor
        )

    await bar_service.pour_shot(
        db, bottle.id, total_ml, actor=actor, reference_id=line.id
    )


async def void_order(
    db: AsyncSession, order_id: uuid.UUID, *, reason: str, actor
) -> PosOrder:
    order = await get_order(db, order_id)
    if order.status == "paid":
        raise DomainError(
            "Cannot void a paid order; process a refund instead",
            status_code=409,
        )
    before = {"status": order.status}
    order.status = "voided"
    await write_audit(
        db,
        user_id=actor.id,
        role=actor.role,
        action="pos.order.void",
        resource_type="pos_order",
        resource_id=str(order.id),
        before=before,
        after={"status": "voided"},
        reason=reason,
    )
    await db.commit()
    return order


# ---------- Payments ----------

async def add_payment(
    db: AsyncSession, order_id: uuid.UUID, payload, *, actor
) -> PosOrder:
    order = await get_order(db, order_id)

    if order.status == "voided":
        raise DomainError("Cannot pay a voided order", status_code=409)
    if order.status == "paid":
        raise DomainError("Order is already paid", status_code=409)
    if order.status == "open":
        raise DomainError(
            "Confirm the order before taking payment", status_code=409
        )

    # Payment must be attributed to the cashier's open shift
    shift = await _require_open_shift(db, order.outlet_id, actor)
    if order.shift_id and order.shift_id != shift.id:
        raise DomainError(
            "This order belongs to a different shift. "
            "Reopen the correct shift to take payment.",
            status_code=409,
        )

    if payload.method in ("card", "mobile_money") and not payload.reference:
        raise DomainError(
            f"A reference is required for {payload.method} payments",
            status_code=422,
        )

    payment = PosPayment(
        order_id=order.id,
        method=payload.method,
        amount=payload.amount,
        reference=payload.reference,
        created_by=actor.id,
    )
    db.add(payment)
    await db.flush()

    paid = sum((p.amount for p in order.payments), Decimal("0")) + payload.amount
    if paid >= order.total:
        order.status = "paid"

    await write_audit(
        db,
        user_id=actor.id,
        role=actor.role,
        action="pos.order.payment",
        resource_type="pos_order",
        resource_id=str(order.id),
        after={
            "method": payload.method,
            "amount": str(payload.amount),
            "reference": payload.reference,
            "paid_total": str(paid),
            "shift_id": str(shift.id),
        },
    )
    await db.commit()
    return await get_order(db, order_id)