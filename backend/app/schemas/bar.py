import uuid
from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field


class BarBottleRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    stock_item_id: uuid.UUID
    store_id: uuid.UUID
    status: str
    initial_ml: Decimal
    remaining_ml: Decimal
    opened_at: datetime
    expires_at: datetime | None
    closed_at: datetime | None
    closed_by: uuid.UUID | None
    discard_reason: str | None


class OpenBottleIn(BaseModel):
    stock_item_id: uuid.UUID
    store_id: uuid.UUID


class PourIn(BaseModel):
    ml: Decimal = Field(gt=0)
    reference_id: uuid.UUID | None = None


class CloseBottleIn(BaseModel):
    reason: str = "finished"
    discarded_ml: Decimal | None = None


class OpenBottleWithItem(BaseModel):
    id: uuid.UUID
    stock_item_id: uuid.UUID
    item_name: str
    item_unit: str
    store_id: uuid.UUID
    status: str
    initial_ml: Decimal
    remaining_ml: Decimal
    percent_left: float
    opened_at: datetime
    expires_at: datetime | None
    is_expired: bool
    closed_at: datetime | None
    discard_reason: str | None


class BarSummary(BaseModel):
    open_bottles: int
    sealed_items: int
    expired_bottles: int
    total_open_ml: Decimal
    total_poured_ml: Decimal