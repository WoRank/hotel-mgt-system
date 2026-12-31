import uuid
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.audit import write_audit
from app.core.errors import DomainError
from app.models.inventory import StockBalance, StockMovement


async def apply_movement(
    db: AsyncSession,
    *,
    store_id: uuid.UUID,
    stock_item_id: uuid.UUID,
    movement_type: str,
    quantity: Decimal,
    reference_type: str | None = None,
    reference_id: uuid.UUID | None = None,
    reason: str | None = None,
    actor,
) -> StockMovement:
    """Apply a stock movement and update the materialized balance in the same transaction.
    Locks the balance row to prevent concurrent races."""
    # 1. Lock the balance row (create if missing)
    balance = (
        await db.execute(
            select(StockBalance)
            .where(
                StockBalance.store_id == store_id,
                StockBalance.stock_item_id == stock_item_id,
            )
            .with_for_update()
        )
    ).scalar_one_or_none()

    if balance is None:
        # Check the store allows negative stock before creating
        from app.models.property import Store
        store = (await db.execute(select(Store).where(Store.id == store_id))).scalar_one()
        if not store.allow_negative_stock and quantity < 0:
            raise DomainError(
                f"Stock item {stock_item_id} has no balance and store does not allow negative stock",
                status_code=409,
            )
        balance = StockBalance(
            store_id=store_id,
            stock_item_id=stock_item_id,
            quantity=Decimal("0"),
        )
        db.add(balance)
        await db.flush()

    new_qty = balance.quantity + quantity

    # 2. Enforce negative-stock policy
    if new_qty < 0:
        from app.models.property import Store
        store = (await db.execute(select(Store).where(Store.id == store_id))).scalar_one()
        if not store.allow_negative_stock:
            raise DomainError(
                f"Insufficient stock for item {stock_item_id}: have {balance.quantity}, need {abs(quantity)}",
                status_code=409,
            )

    # 3. Write immutable movement
    movement = StockMovement(
        store_id=store_id,
        stock_item_id=stock_item_id,
        movement_type=movement_type,
        quantity=quantity,
        reference_type=reference_type,
        reference_id=reference_id,
        reason=reason,
        created_by=actor.id,
    )
    db.add(movement)

    # 4. Update materialized balance
    balance.quantity = new_qty

    await db.flush()
    return movement


async def list_balances(db: AsyncSession, store_id: uuid.UUID) -> list[StockBalance]:
    return (
        await db.execute(select(StockBalance).where(StockBalance.store_id == store_id))
    ).scalars().all()