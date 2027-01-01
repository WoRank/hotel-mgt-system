import uuid
from datetime import datetime, timedelta, timezone
from decimal import Decimal

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.audit import write_audit
from app.core.errors import DomainError
from app.models.bar import BarBottle
from app.models.inventory import StockItem, StockMovement
from app.services import inventory_service


async def get_bottle(db: AsyncSession, bottle_id: uuid.UUID) -> BarBottle:
    bottle = (
        await db.execute(select(BarBottle).where(BarBottle.id == bottle_id))
    ).scalar_one_or_none()
    if not bottle:
        raise DomainError("Bottle not found", status_code=404)
    return bottle


async def open_bottle(
    db: AsyncSession,
    stock_item_id: uuid.UUID,
    store_id: uuid.UUID,
    *,
    actor,
) -> BarBottle:
    item = (
        await db.execute(select(StockItem).where(StockItem.id == stock_item_id))
    ).scalar_one_or_none()
    if not item:
        raise DomainError("Stock item not found", status_code=404)
    if not item.is_bar_item:
        raise DomainError("Item is not flagged as a bar item", status_code=400)
    if not item.bottle_size_ml:
        raise DomainError("Stock item has no bottle_size_ml configured", status_code=400)

    # Deduct one SEALED bottle from stock
    await inventory_service.apply_movement(
        db,
        store_id=store_id,
        stock_item_id=stock_item_id,
        movement_type="bar_open",
        quantity=Decimal("-1"),
        reason="Bottle opened for service",
        actor=actor,
    )

    expires_at = None
    if item.shelf_life_days:
        expires_at = datetime.now(timezone.utc) + timedelta(days=item.shelf_life_days)

    bottle = BarBottle(
        stock_item_id=stock_item_id,
        store_id=store_id,
        status="open",
        initial_ml=Decimal(item.bottle_size_ml),
        remaining_ml=Decimal(item.bottle_size_ml),
        expires_at=expires_at,
    )
    db.add(bottle)
    await db.flush()

    await write_audit(
        db,
        user_id=actor.id,
        role=actor.role,
        action="bar.bottle.open",
        resource_type="bar_bottle",
        resource_id=str(bottle.id),
        after={
            "stock_item_id": str(stock_item_id),
            "store_id": str(store_id),
            "initial_ml": str(item.bottle_size_ml),
        },
    )
    await db.commit()
    await db.refresh(bottle)
    return bottle


async def pour_shot(
    db: AsyncSession,
    bottle_id: uuid.UUID,
    ml: Decimal,
    *,
    actor,
    reference_id: uuid.UUID | None = None,
) -> BarBottle:
    bottle = await get_bottle(db, bottle_id)
    if bottle.status != "open":
        raise DomainError("Bottle is not open", status_code=409)
    if bottle.remaining_ml < ml:
        raise DomainError(
            f"Only {bottle.remaining_ml}ml remaining in this bottle",
            status_code=409,
        )

    bottle.remaining_ml = bottle.remaining_ml - ml
    if bottle.remaining_ml <= 0:
        bottle.status = "finished"
        bottle.remaining_ml = Decimal("0")
        bottle.closed_at = datetime.now(timezone.utc)
        bottle.closed_by = actor.id

    # Record an audit movement WITHOUT the sealed-balance check
    movement = StockMovement(
        store_id=bottle.store_id,
        stock_item_id=bottle.stock_item_id,
        movement_type="bar_pour",
        quantity=-ml,
        reference_type="pos_order_line" if reference_id else None,
        reference_id=reference_id,
        reason=f"Pour {ml}ml from bottle {bottle.id}",
        created_by=actor.id,
    )
    db.add(movement)

    await db.commit()
    await db.refresh(bottle)
    return bottle


async def close_bottle(
    db: AsyncSession,
    bottle_id: uuid.UUID,
    *,
    reason: str,
    actor,
    discarded_ml: Decimal | None = None,
) -> BarBottle:
    bottle = await get_bottle(db, bottle_id)
    if bottle.status != "open":
        raise DomainError("Bottle is already closed", status_code=409)

    # If closing with remaining liquid and no explicit discard amount,
    # record the remaining as wastage
    discard_amount = discarded_ml
    if discard_amount is None and bottle.remaining_ml > 0:
        discard_amount = bottle.remaining_ml

    if discard_amount and discard_amount > 0:
        movement = StockMovement(
            store_id=bottle.store_id,
            stock_item_id=bottle.stock_item_id,
            movement_type="wastage",
            quantity=-discard_amount,
            reason=f"Bar discard: {reason}",
            created_by=actor.id,
        )
        db.add(movement)
        bottle.status = "discarded"
        bottle.discard_reason = reason
    else:
        bottle.status = "finished"

    bottle.remaining_ml = Decimal("0")
    bottle.closed_at = datetime.now(timezone.utc)
    bottle.closed_by = actor.id

    await write_audit(
        db,
        user_id=actor.id,
        role=actor.role,
        action="bar.bottle.close",
        resource_type="bar_bottle",
        resource_id=str(bottle.id),
        after={
            "status": bottle.status,
            "discarded_ml": str(discard_amount) if discard_amount else None,
            "reason": reason,
        },
    )
    await db.commit()
    await db.refresh(bottle)
    return bottle


async def list_open_bottles(db: AsyncSession, store_id: uuid.UUID) -> list[dict]:
    rows = (
        await db.execute(
            select(BarBottle, StockItem)
            .join(StockItem, StockItem.id == BarBottle.stock_item_id)
            .where(
                BarBottle.store_id == store_id,
                BarBottle.status == "open",
            )
            .order_by(BarBottle.opened_at.desc())
        )
    ).all()

    now = datetime.now(timezone.utc)
    out = []
    for bottle, item in rows:
        percent = (
            float(bottle.remaining_ml / bottle.initial_ml) * 100
            if bottle.initial_ml
            else 0
        )
        is_expired = bottle.expires_at is not None and bottle.expires_at < now
        out.append(
            {
                "id": bottle.id,
                "stock_item_id": bottle.stock_item_id,
                "item_name": item.name,
                "item_unit": item.unit,
                "store_id": bottle.store_id,
                "status": bottle.status,
                "initial_ml": bottle.initial_ml,
                "remaining_ml": bottle.remaining_ml,
                "percent_left": round(percent, 1),
                "opened_at": bottle.opened_at,
                "expires_at": bottle.expires_at,
                "is_expired": is_expired,
                "closed_at": bottle.closed_at,
                "discard_reason": bottle.discard_reason,
            }
        )
    return out


async def expiry_alerts(db: AsyncSession, store_id: uuid.UUID) -> list[dict]:
    bottles = await list_open_bottles(db, store_id)
    return [b for b in bottles if b["is_expired"]]


async def bar_summary(db: AsyncSession, store_id: uuid.UUID) -> dict:
    open_count = (
        await db.execute(
            select(func.count(BarBottle.id)).where(
                BarBottle.store_id == store_id,
                BarBottle.status == "open",
            )
        )
    ).scalar() or 0

    total_open_ml = (
        await db.execute(
            select(func.coalesce(func.sum(BarBottle.remaining_ml), 0)).where(
                BarBottle.store_id == store_id,
                BarBottle.status == "open",
            )
        )
    ).scalar() or 0

    total_poured_ml = (
        await db.execute(
            select(
                func.coalesce(
                    func.sum(BarBottle.initial_ml - BarBottle.remaining_ml), 0
                )
            ).where(BarBottle.store_id == store_id)
        )
    ).scalar() or 0

    sealed_items = (
        await db.execute(
            select(func.count(StockItem.id)).where(StockItem.is_bar_item == True)
        )
    ).scalar() or 0

    expired = (
        await db.execute(
            select(func.count(BarBottle.id)).where(
                BarBottle.store_id == store_id,
                BarBottle.status == "open",
                BarBottle.expires_at.is_not(None),
                BarBottle.expires_at < datetime.now(timezone.utc),
            )
        )
    ).scalar() or 0

    return {
        "open_bottles": open_count,
        "sealed_items": sealed_items,
        "expired_bottles": expired,
        "total_open_ml": Decimal(str(total_open_ml)),
        "total_poured_ml": Decimal(str(total_poured_ml)),
    }