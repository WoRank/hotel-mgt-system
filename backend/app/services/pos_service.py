# app/services/pos_service.py
import uuid
from datetime import datetime, timezone
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.audit import write_audit
from app.core.errors import DomainError
from app.models.inventory import Recipe, RecipeLine, StockBalance, StockMovement
from app.models.pos import MenuItem, PosOrder, PosOrderLine, PosPayment
from app.services import inventory_service
from app.schemas import shift


async def confirm_order(
    db: AsyncSession, order_id: uuid.UUID, *, actor
) -> PosOrder:
    """Confirm a POS order: finalize totals, deduct recipe stock, record movements.
    All in one transaction. If stock deduction fails, nothing commits."""
    order = await get_order(db, order_id)

    if order.status != "open":
        raise DomainError(f"Cannot confirm order in status '{order.status}'", status_code=409)

    # 1. Recalculate totals from lines
    subtotal = sum((line.line_total for line in order.lines), Decimal("0"))
    order.subtotal = subtotal
    order.total = subtotal - order.discount_total + order.tax_total
    order.status = "confirmed"
    order.confirmed_at = datetime.now(timezone.utc)

    # 2. Recipe-based stock deduction (only for outlets that track stock)
    for line in order.lines:
        await _deduct_recipe_for_line(db, line, order, actor=actor)

    # 3. Audit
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
    """Look up the menu item's recipe; if it exists, deduct each ingredient from stock."""
    recipe = (
        await db.execute(
            select(Recipe)
            .options(selectinload(Recipe.lines))
            .where(Recipe.menu_item_id == line.menu_item_id, Recipe.is_active == True)
        )
    ).scalar_one_or_none()

    if not recipe:
        return  # Menu item has no recipe — no stock deduction (e.g. bottled drinks)

    for recipe_line in recipe.lines:
        deduct_qty = recipe_line.quantity * line.quantity
        await inventory_service.apply_movement(
            db,
            store_id=order.outlet_id,
            stock_item_id=recipe_line.stock_item_id,
            movement_type="sale_deduction",
            quantity=-deduct_qty,  # negative = outflow
            reference_type="pos_order_line",
            reference_id=line.id,
            reason=f"Recipe deduction for order {order.id}",
            actor=actor,
        )


async def get_order(db: AsyncSession, order_id: uuid.UUID) -> PosOrder:
    stmt = (
        select(PosOrder)
        .options(selectinload(PosOrder.lines), selectinload(PosOrder.payments))
        .where(PosOrder.id == order_id)
    )
    order = (await db.execute(stmt)).scalar_one_or_none()
    if not order:
        raise DomainError("Order not found", status_code=404)
    return order


async def create_order(db: AsyncSession, payload, *, actor) -> PosOrder:
    
    order = PosOrder(
        outlet_id=payload.outlet_id,
        order_type=payload.order_type,
        table_number=payload.table_number,
        room_id=payload.room_id,
        guest_id=payload.guest_id,
        shift_id=shift.id if shift else None, 
        created_by=actor.id,
    )
    db.add(order)
    await db.flush()

    for line_in in payload.lines:
        menu_item = (
            await db.execute(select(MenuItem).where(MenuItem.id == line_in.menu_item_id))
        ).scalar_one_or_none()
        if not menu_item or not menu_item.is_active:
            raise DomainError(f"Menu item {line_in.menu_item_id} not found or inactive", status_code=404)
        line_total = menu_item.price * line_in.quantity
        db.add(PosOrderLine(
            order_id=order.id,
            menu_item_id=line_in.menu_item_id,
            quantity=line_in.quantity,
            unit_price=menu_item.price,
            line_total=line_total,
        ))

    await db.flush()
    await db.commit()
    return await get_order(db, order.id)


async def void_order(db: AsyncSession, order_id: uuid.UUID, *, reason: str, actor) -> PosOrder:
    """Void a confirmed order. Does NOT reverse stock movements in Phase 2
    (a reversal ledger is Phase 3); it marks the order voided and writes audit."""
    order = await get_order(db, order_id)
    if order.status == "paid":
        raise DomainError("Cannot void a paid order; process a refund instead", status_code=409)
    before = {"status": order.status}
    order.status = "voided"
    await write_audit(
        db, user_id=actor.id, role=actor.role,
        action="pos.order.void", resource_type="pos_order",
        resource_id=str(order.id), before=before,
        after={"status": "voided"}, reason=reason,
    )
    await db.commit()
    return order

async def add_payment(db: AsyncSession, order_id: uuid.UUID, payload, *, actor) -> PosOrder:
    """Record a payment against an order; mark paid when total is covered."""
    order = await get_order(db, order_id)
    if order.status == "voided":
        raise DomainError("Cannot pay a voided order", status_code=409)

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
        db, user_id=actor.id, role=actor.role,
        action="pos.order.payment", resource_type="pos_order",
        resource_id=str(order.id),
        after={"method": payload.method, "amount": str(payload.amount)},
    )
    await db.commit()
    return await get_order(db, order_id)

