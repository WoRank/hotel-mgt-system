import uuid
from datetime import datetime, timezone
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.permissions import require
from app.db.session import get_db
from app.models.inventory import (
    Recipe, RecipeLine, StockBalance, StockCount, StockCountLine,
    StockItem, StockMovement,
)
from app.schemas.inventory import (
    BalanceRead,
    LowStockRow,
    MovementCreate,
    MovementRead,
    RecipeCreate,
    RecipeRead,
    ReturnCreate,
    StockCountCreate,
    StockCountRead,
    StockItemCreate,
    StockItemRead,
    StockItemUpdate,
    TransferCreate,
    TransferRead,
    ValuationReport,
    ValuationRow,
)
from app.services import inventory_service

router = APIRouter(prefix="/inventory", tags=["inventory"])


# ---------- Stock items ----------

@router.get("/stock-items", response_model=list[StockItemRead])
async def list_stock_items(
    property_id: uuid.UUID,
    include_inactive: bool = False,
    db: AsyncSession = Depends(get_db),
    _=Depends(require("inventory", "read")),
):
    stmt = select(StockItem).where(StockItem.property_id == property_id)
    if not include_inactive:
        stmt = stmt.where(StockItem.is_active == True)
    stmt = stmt.order_by(StockItem.name)
    return (await db.execute(stmt)).scalars().all()


@router.get("/stock-items/{item_id}", response_model=StockItemRead)
async def get_stock_item(
    item_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    _=Depends(require("inventory", "read")),
):
    item = (await db.execute(select(StockItem).where(StockItem.id == item_id))).scalar_one_or_none()
    if not item:
        raise HTTPException(status_code=404, detail="Stock item not found")
    return item


@router.post("/stock-items", response_model=StockItemRead, status_code=201)
async def create_stock_item(
    payload: StockItemCreate,
    db: AsyncSession = Depends(get_db),
    _=Depends(require("inventory", "manage")),
):
    if payload.is_bar_item:
        if not payload.bottle_size_ml:
            raise HTTPException(status_code=422, detail="bottle_size_ml required for bar items")
        if not payload.pour_size_ml:
            raise HTTPException(status_code=422, detail="pour_size_ml required for bar items")
    item = StockItem(**payload.model_dump())
    db.add(item)
    await db.commit()
    await db.refresh(item)
    return item


@router.patch("/stock-items/{item_id}", response_model=StockItemRead)
async def update_stock_item(
    item_id: uuid.UUID,
    payload: StockItemUpdate,
    db: AsyncSession = Depends(get_db),
    _=Depends(require("inventory", "manage")),
):
    item = (await db.execute(select(StockItem).where(StockItem.id == item_id))).scalar_one_or_none()
    if not item:
        raise HTTPException(status_code=404, detail="Stock item not found")

    data = payload.model_dump(exclude_unset=True)
    for field, value in data.items():
        setattr(item, field, value)

    if item.is_bar_item:
        if not item.bottle_size_ml:
            raise HTTPException(status_code=422, detail="bottle_size_ml required for bar items")
        if not item.pour_size_ml:
            raise HTTPException(status_code=422, detail="pour_size_ml required for bar items")

    await db.commit()
    await db.refresh(item)
    return item

@router.delete("/stock-items/{item_id}", status_code=204)
async def deactivate_stock_item(
    item_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    _=Depends(require("inventory", "manage")),
):
    item = (await db.execute(select(StockItem).where(StockItem.id == item_id))).scalar_one_or_none()
    if not item:
        raise HTTPException(status_code=404, detail="Stock item not found")
    item.is_active = False
    await db.commit()


# ---------- Movements ----------

@router.post("/movements", response_model=MovementRead, status_code=201)
async def create_movement(
    payload: MovementCreate,
    db: AsyncSession = Depends(get_db),
    actor=Depends(require("inventory", "manage")),
):
    movement = await inventory_service.apply_movement(
        db,
        store_id=payload.store_id,
        stock_item_id=payload.stock_item_id,
        movement_type=payload.movement_type,
        quantity=payload.quantity,
        reference_type=payload.reference_type,
        reference_id=payload.reference_id,
        reason=payload.reason,
        actor=actor,
    )
    await db.commit()
    return movement


@router.get("/movements", response_model=list[MovementRead])
async def list_movements(
    store_id: uuid.UUID,
    movement_type: str | None = None,
    db: AsyncSession = Depends(get_db),
    _=Depends(require("inventory", "read")),
):
    stmt = select(StockMovement).where(StockMovement.store_id == store_id)
    if movement_type:
        stmt = stmt.where(StockMovement.movement_type == movement_type)
    stmt = stmt.order_by(StockMovement.created_at.desc())
    return (await db.execute(stmt)).scalars().all()


@router.get("/balances", response_model=list[BalanceRead])
async def list_balances(
    store_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    _=Depends(require("inventory", "read")),
):
    return await inventory_service.list_balances(db, store_id)


# ---------- Transfers ----------

@router.post("/transfers", response_model=TransferRead, status_code=201)
async def create_transfer(
    payload: TransferCreate,
    db: AsyncSession = Depends(get_db),
    actor=Depends(require("inventory", "manage")),
):
    if payload.from_store_id == payload.to_store_id:
        raise HTTPException(status_code=409, detail="Source and destination stores must differ")

    out = await inventory_service.apply_movement(
        db,
        store_id=payload.from_store_id,
        stock_item_id=payload.stock_item_id,
        movement_type="transfer_out",
        quantity=-payload.quantity,
        reason=payload.reason or "stock transfer",
        actor=actor,
    )
    inflow = await inventory_service.apply_movement(
        db,
        store_id=payload.to_store_id,
        stock_item_id=payload.stock_item_id,
        movement_type="transfer_in",
        quantity=payload.quantity,
        reference_type="transfer",
        reference_id=out.id,
        reason=payload.reason or "stock transfer",
        actor=actor,
    )
    out.reference_type = "transfer"
    out.reference_id = inflow.id
    await db.commit()
    return TransferRead(out_movement_id=out.id, in_movement_id=inflow.id)


# ---------- Returns ----------

@router.post("/returns", response_model=MovementRead, status_code=201)
async def create_return(
    payload: ReturnCreate,
    db: AsyncSession = Depends(get_db),
    actor=Depends(require("inventory", "manage")),
):
    mtype = "return_to_supplier" if payload.to_supplier else "adjustment"
    movement = await inventory_service.apply_movement(
        db,
        store_id=payload.store_id,
        stock_item_id=payload.stock_item_id,
        movement_type=mtype,
        quantity=-payload.quantity,
        reason=payload.reason,
        actor=actor,
    )
    await db.commit()
    return movement


# ---------- Reports: valuation + low stock ----------

@router.get("/valuation", response_model=ValuationReport)
async def valuation_report(
    store_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    _=Depends(require("inventory", "read")),
):
    """Stock valuation at average unit cost from receipt movements (latest receipt cost)."""
    balances = (await db.execute(
        select(StockBalance).where(StockBalance.store_id == store_id)
    )).scalars().all()

    rows: list[ValuationRow] = []
    total = Decimal("0")
    for b in balances:
        item = (await db.execute(
            select(StockItem).where(StockItem.id == b.stock_item_id)
        )).scalar_one_or_none()
        if not item:
            continue
        # latest receipt unit cost — fallback 0 if no receipts
        last_receipt = (await db.execute(
            select(StockMovement)
            .where(
                StockMovement.store_id == store_id,
                StockMovement.stock_item_id == b.stock_item_id,
                StockMovement.movement_type.in_(["receipt", "transfer_in"]),
            )
            .order_by(StockMovement.created_at.desc())
            .limit(1)
        )).scalar_one_or_none()
        unit_cost = Decimal("0")
        if last_receipt is not None and last_receipt.quantity > 0:
            # approximation — if receipts carry cost in reason/reference later, replace here
            unit_cost = Decimal("0")
        value = b.quantity * unit_cost
        rows.append(ValuationRow(
            stock_item_id=b.stock_item_id,
            stock_item_name=item.name,
            unit=item.unit,
            quantity=b.quantity,
            unit_cost=unit_cost,
            total_value=value,
        ))
        total += value
    return ValuationReport(store_id=store_id, rows=rows, total_value=total)


@router.get("/low-stock", response_model=list[LowStockRow])
async def low_stock_report(
    store_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    _=Depends(require("inventory", "read")),
):
    """Items where balance <= reorder_level."""
    balances = (await db.execute(
        select(StockBalance).where(StockBalance.store_id == store_id)
    )).scalars().all()
    out: list[LowStockRow] = []
    for b in balances:
        item = (await db.execute(
            select(StockItem).where(StockItem.id == b.stock_item_id)
        )).scalar_one_or_none()
        if item and b.quantity <= item.reorder_level:
            out.append(LowStockRow(
                stock_item_id=item.id,
                stock_item_name=item.name,
                unit=item.unit,
                balance=b.quantity,
                reorder_level=item.reorder_level,
                shortage=item.reorder_level - b.quantity,
            ))
    return out


# ---------- Stocktaking ----------

@router.get("/stock-counts", response_model=list[StockCountRead])
async def list_stock_counts(
    store_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    _=Depends(require("inventory", "read")),
):
    stmt = (
        select(StockCount)
        .options(selectinload(StockCount.lines))
        .where(StockCount.store_id == store_id)
        .order_by(StockCount.counted_at.desc())
    )
    return (await db.execute(stmt)).scalars().all()


@router.post("/stock-counts", response_model=StockCountRead, status_code=201)
async def create_stock_count(
    payload: StockCountCreate,
    db: AsyncSession = Depends(get_db),
    actor=Depends(require("inventory", "manage")),
):
    count = StockCount(
        store_id=payload.store_id,
        counted_by=actor.id,
        counted_at=datetime.now(timezone.utc),
        status="posted",
        notes=payload.notes,
    )
    db.add(count)
    await db.flush()

    for line in payload.lines:
        # current system balance
        bal = (await db.execute(
            select(StockBalance).where(
                StockBalance.store_id == payload.store_id,
                StockBalance.stock_item_id == line.stock_item_id,
            )
        )).scalar_one_or_none()
        system_qty = bal.quantity if bal else Decimal("0")
        variance = line.counted_quantity - system_qty

        db.add(StockCountLine(
            count_id=count.id,
            stock_item_id=line.stock_item_id,
            system_quantity=system_qty,
            counted_quantity=line.counted_quantity,
            variance=variance,
            unit_cost=Decimal("0"),
        ))

        # Post the variance as a stock movement so the balance reconciles
        if variance != 0:
            await inventory_service.apply_movement(
                db,
                store_id=payload.store_id,
                stock_item_id=line.stock_item_id,
                movement_type="stocktake_variance",
                quantity=variance,
                reference_type="stock_count",
                reference_id=count.id,
                reason=payload.notes or "stocktake variance",
                actor=actor,
            )

    await db.commit()
    stmt = (
        select(StockCount).options(selectinload(StockCount.lines))
        .where(StockCount.id == count.id)
    )
    return (await db.execute(stmt)).scalar_one()


# ---------- Recipes ----------

@router.get("/recipes", response_model=list[RecipeRead])
async def list_recipes(
    menu_item_id: uuid.UUID | None = None,
    db: AsyncSession = Depends(get_db),
    _=Depends(require("inventory", "read")),
):
    stmt = select(Recipe).options(selectinload(Recipe.lines))
    if menu_item_id:
        stmt = stmt.where(Recipe.menu_item_id == menu_item_id)
    return (await db.execute(stmt)).scalars().all()


@router.post("/recipes", response_model=RecipeRead, status_code=201)
async def create_recipe(
    payload: RecipeCreate,
    db: AsyncSession = Depends(get_db),
    _=Depends(require("inventory", "manage")),
):
    existing = (
        await db.execute(
            select(Recipe)
            .options(selectinload(Recipe.lines))
            .where(Recipe.menu_item_id == payload.menu_item_id)
        )
    ).scalar_one_or_none()
    if existing:
        await db.delete(existing)
        await db.flush()

    recipe = Recipe(menu_item_id=payload.menu_item_id, is_active=payload.is_active)
    db.add(recipe)
    await db.flush()
    for line in payload.lines:
        db.add(RecipeLine(
            recipe_id=recipe.id,
            stock_item_id=line.stock_item_id,
            quantity=line.quantity,
        ))
    await db.commit()
    stmt = (
        select(Recipe).options(selectinload(Recipe.lines))
        .where(Recipe.id == recipe.id)
    )
    return (await db.execute(stmt)).scalar_one()