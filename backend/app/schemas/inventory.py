import uuid
from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field


class StockItemCreate(BaseModel):
    property_id: uuid.UUID
    name: str
    unit: str
    reorder_level: Decimal = Decimal("0")
    is_active: bool = True


class StockItemRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    property_id: uuid.UUID
    name: str
    unit: str
    reorder_level: Decimal
    is_active: bool


class RecipeLineIn(BaseModel):
    stock_item_id: uuid.UUID
    quantity: Decimal = Field(gt=0)


class RecipeCreate(BaseModel):
    menu_item_id: uuid.UUID
    is_active: bool = True
    lines: list[RecipeLineIn] = Field(min_length=1)


class MovementCreate(BaseModel):
    store_id: uuid.UUID
    stock_item_id: uuid.UUID
    movement_type: str
    quantity: Decimal
    reason: str | None = None


class MovementRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    store_id: uuid.UUID
    stock_item_id: uuid.UUID
    movement_type: str
    quantity: Decimal
    reference_type: str | None
    reference_id: uuid.UUID | None
    reason: str | None
    created_by: uuid.UUID
    created_at: datetime


class BalanceRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    store_id: uuid.UUID
    stock_item_id: uuid.UUID
    quantity: Decimal

class RecipeLineRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    stock_item_id: uuid.UUID
    quantity: Decimal


class RecipeRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    menu_item_id: uuid.UUID
    is_active: bool
    lines: list[RecipeLineRead] = []