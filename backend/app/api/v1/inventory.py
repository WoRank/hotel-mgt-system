import uuid

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.permissions import require
from app.db.session import get_db
from app.models.inventory import StockItem, StockMovement
from app.schemas.inventory import (
    BalanceRead, MovementCreate, MovementRead, RecipeCreate,
    StockItemCreate, StockItemRead,
)
from app.services import inventory_service
from app.models.inventory import Recipe, RecipeLine
from app.models.pos import MenuItem
from app.schemas.inventory import RecipeCreate, RecipeRead
from sqlalchemy.orm import selectinload

router = APIRouter(prefix="/inventory", tags=["inventory"])


@router.get("/stock-items", response_model=list[StockItemRead])
async def list_stock_items(
    property_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    _=Depends(require("inventory", "read")),
):
    rows = (await db.execute(
        select(StockItem).where(StockItem.property_id == property_id)
        .order_by(StockItem.name)
    )).scalars().all()
    return rows


@router.post("/stock-items", response_model=StockItemRead, status_code=201)
async def create_stock_item(
    payload: StockItemCreate,
    db: AsyncSession = Depends(get_db),
    _=Depends(require("inventory", "manage")),
):
    item = StockItem(**payload.model_dump())
    db.add(item)
    await db.commit()
    await db.refresh(item)
    return item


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
        reason=payload.reason,
        actor=actor,
    )
    await db.commit()
    return movement


@router.get("/movements", response_model=list[MovementRead])
async def list_movements(
    store_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    _=Depends(require("inventory", "read")),
):
    rows = (await db.execute(
        select(StockMovement).where(StockMovement.store_id == store_id)
        .order_by(StockMovement.created_at.desc())
    )).scalars().all()
    return rows


@router.get("/balances", response_model=list[BalanceRead])
async def list_balances(
    store_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    _=Depends(require("inventory", "read")),
):
    return await inventory_service.list_balances(db, store_id)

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
    # One recipe per menu item — replace if one already exists
    existing = (
        await db.execute(
            select(Recipe)
            .options(selectinload(Recipe.lines))
            .where(Recipe.menu_item_id == payload.menu_item_id)
        )
    ).scalar_one_or_none()

    if existing:
        # Remove old lines and deactivate old recipe
        for line in existing.lines:
            await db.delete(line)
        existing.is_active = False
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
        select(Recipe)
        .options(selectinload(Recipe.lines))
        .where(Recipe.id == recipe.id)
    )
    return (await db.execute(stmt)).scalar_one()