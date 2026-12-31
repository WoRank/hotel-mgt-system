import uuid
from datetime import date, datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field


class SupplierCreate(BaseModel):
    property_id: uuid.UUID
    name: str
    contact_name: str | None = None
    phone: str | None = None
    email: str | None = None


class SupplierRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    property_id: uuid.UUID
    name: str
    contact_name: str | None
    phone: str | None
    email: str | None


class PurchaseOrderLineIn(BaseModel):
    stock_item_id: uuid.UUID
    quantity: Decimal = Field(gt=0)
    unit_cost: Decimal = Field(ge=0)


class PurchaseOrderCreate(BaseModel):
    property_id: uuid.UUID
    supplier_id: uuid.UUID
    order_date: date | None = None
    expected_date: date | None = None
    lines: list[PurchaseOrderLineIn] = Field(min_length=1)


class PurchaseOrderLineRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    stock_item_id: uuid.UUID
    quantity: Decimal
    unit_cost: Decimal


class PurchaseOrderRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    property_id: uuid.UUID
    supplier_id: uuid.UUID
    status: str
    order_date: date
    expected_date: date | None
    created_by: uuid.UUID
    created_at: datetime
    lines: list[PurchaseOrderLineRead] = []


class GoodsReceivedNoteCreate(BaseModel):
    purchase_order_id: uuid.UUID
    store_id: uuid.UUID
    notes: str | None = None


class GoodsReceivedNoteRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    purchase_order_id: uuid.UUID
    store_id: uuid.UUID
    received_by: uuid.UUID
    received_at: datetime
    notes: str | None