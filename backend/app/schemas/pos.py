import uuid
from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field


class MenuCategoryRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    outlet_id: uuid.UUID
    name: str
    sort_order: int


class MenuItemRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    outlet_id: uuid.UUID
    category_id: uuid.UUID | None
    name: str
    price: Decimal
    is_active: bool
    available_for_room_service: bool


class OrderLineIn(BaseModel):
    menu_item_id: uuid.UUID
    quantity: Decimal = Field(gt=0)
    notes: str | None = None


class OrderCreate(BaseModel):
    outlet_id: uuid.UUID
    order_type: str = "dine_in"
    table_number: str | None = None
    room_id: uuid.UUID | None = None
    guest_id: uuid.UUID | None = None
    lines: list[OrderLineIn] = Field(min_length=1)


class OrderLineRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    menu_item_id: uuid.UUID
    quantity: Decimal
    unit_price: Decimal
    line_total: Decimal
    notes: str | None


class PaymentCreate(BaseModel):
    method: str
    amount: Decimal = Field(gt=0)
    reference: str | None = None


class PaymentRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    method: str
    amount: Decimal
    reference: str | None
    created_at: datetime


class OrderRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    outlet_id: uuid.UUID
    shift_id: uuid.UUID | None
    order_type: str
    table_number: str | None
    room_id: uuid.UUID | None
    guest_id: uuid.UUID | None
    status: str
    subtotal: Decimal
    tax_total: Decimal
    discount_total: Decimal
    total: Decimal
    created_by: uuid.UUID
    created_at: datetime
    confirmed_at: datetime | None
    lines: list[OrderLineRead] = []
    payments: list[PaymentRead] = []

class MenuCategoryCreate(BaseModel):
    outlet_id: uuid.UUID
    name: str
    sort_order: int = 0


class MenuItemCreate(BaseModel):
    outlet_id: uuid.UUID
    category_id: uuid.UUID | None = None
    name: str
    price: Decimal = Field(ge=0)
    is_active: bool = True
    available_for_room_service: bool = False