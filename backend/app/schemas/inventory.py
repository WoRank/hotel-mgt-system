import uuid
from datetime import datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

MovementType = Literal[
    "receipt", "issue", "transfer_out", "transfer_in",
    "adjustment", "sale_deduction", "return_to_supplier",
    "wastage", "stocktake_variance",
    "bar_open", "bar_pour",
]


class StockItemCreate(BaseModel):
    property_id: uuid.UUID
    name: str = Field(min_length=1, max_length=150)
    unit: str = Field(min_length=1, max_length=20)
    reorder_level: Decimal = Decimal("0")
    is_active: bool = True
    # Bar fields (optional — omit or set is_bar_item=False for non-bar items)
    is_bar_item: bool = False
    bottle_size_ml: int | None = None
    pour_size_ml: int | None = None
    shelf_life_days: int | None = None

class StockItemUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=150)
    unit: str | None = Field(default=None, min_length=1, max_length=20)
    reorder_level: Decimal | None = None
    is_active: bool | None = None
    is_bar_item: bool | None = None
    bottle_size_ml: int | None = None
    pour_size_ml: int | None = None
    shelf_life_days: int | None = None


class StockItemRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    property_id: uuid.UUID
    name: str
    unit: str
    reorder_level: Decimal
    is_active: bool
    is_bar_item: bool
    bottle_size_ml: int | None
    pour_size_ml: int | None
    shelf_life_days: int | None


class RecipeLineIn(BaseModel):
    stock_item_id: uuid.UUID
    quantity: Decimal = Field(gt=0)


class RecipeCreate(BaseModel):
    menu_item_id: uuid.UUID
    is_active: bool = True
    lines: list[RecipeLineIn] = Field(min_length=1)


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


class MovementCreate(BaseModel):
    store_id: uuid.UUID
    stock_item_id: uuid.UUID
    movement_type: MovementType
    quantity: Decimal
    reason: str | None = None
    reference_type: str | None = None
    reference_id: uuid.UUID | None = None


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


class TransferCreate(BaseModel):
    from_store_id: uuid.UUID
    to_store_id: uuid.UUID
    stock_item_id: uuid.UUID
    quantity: Decimal = Field(gt=0)
    reason: str | None = None


class TransferRead(BaseModel):
    out_movement_id: uuid.UUID
    in_movement_id: uuid.UUID


class ReturnCreate(BaseModel):
    store_id: uuid.UUID
    stock_item_id: uuid.UUID
    quantity: Decimal = Field(gt=0)
    reason: str = Field(min_length=1)
    to_supplier: bool = False   # True -> return_to_supplier, False -> internal return (reversal of an issue)


class StockCountLineIn(BaseModel):
    stock_item_id: uuid.UUID
    counted_quantity: Decimal = Field(ge=0)


class StockCountCreate(BaseModel):
    store_id: uuid.UUID
    notes: str | None = None
    lines: list[StockCountLineIn] = Field(min_length=1)


class StockCountLineRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    stock_item_id: uuid.UUID
    system_quantity: Decimal
    counted_quantity: Decimal
    variance: Decimal
    unit_cost: Decimal


class StockCountRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    store_id: uuid.UUID
    counted_by: uuid.UUID
    counted_at: datetime
    status: str
    notes: str | None
    lines: list[StockCountLineRead] = []


class ValuationRow(BaseModel):
    stock_item_id: uuid.UUID
    stock_item_name: str
    unit: str
    quantity: Decimal
    unit_cost: Decimal
    total_value: Decimal


class ValuationReport(BaseModel):
    store_id: uuid.UUID
    rows: list[ValuationRow]
    total_value: Decimal


class LowStockRow(BaseModel):
    stock_item_id: uuid.UUID
    stock_item_name: str
    unit: str
    balance: Decimal
    reorder_level: Decimal
    shortage: Decimal

class ConsumptionRow(BaseModel):
    stock_item_id: uuid.UUID
    stock_item_name: str
    unit: str
    opening_quantity: Decimal
    received_quantity: Decimal
    consumed_quantity: Decimal
    closing_quantity: Decimal


class ConsumptionReport(BaseModel):
    store_id: uuid.UUID
    from_date: datetime
    to_date: datetime
    rows: list[ConsumptionRow]
    total_consumed_value: Decimal | None = None


class MovementLedgerRow(BaseModel):
    created_at: datetime
    movement_type: str
    stock_item_id: uuid.UUID
    stock_item_name: str
    store_id: uuid.UUID
    store_name: str
    quantity: Decimal
    reason: str | None
    reference_type: str | None
    reference_id: uuid.UUID | None
    created_by: uuid.UUID


class MovementLedgerReport(BaseModel):
    store_id: uuid.UUID | None = None
    stock_item_id: uuid.UUID | None = None
    from_date: datetime
    to_date: datetime
    rows: list[MovementLedgerRow]

class SlowMovingRow(BaseModel):
    stock_item_id: uuid.UUID
    stock_item_name: str
    unit: str
    balance: Decimal
    last_movement_at: datetime | None
    days_since_last_movement: int | None


class SlowMovingReport(BaseModel):
    store_id: uuid.UUID
    threshold_days: int
    rows: list[SlowMovingRow]


class VarianceRow(BaseModel):
    stock_item_id: uuid.UUID
    stock_item_name: str
    unit: str
    system_quantity: Decimal
    counted_quantity: Decimal
    variance: Decimal
    unit_cost: Decimal
    variance_value: Decimal


class VarianceReport(BaseModel):
    store_id: uuid.UUID
    stock_count_id: uuid.UUID | None = None
    rows: list[VarianceRow]
    total_variance_value: Decimal