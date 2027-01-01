import uuid
from datetime import date
from decimal import Decimal
from pydantic import BaseModel


class RoomTypeCreate(BaseModel):
    property_id: uuid.UUID
    name: str
    base_rate: Decimal
    capacity: int = 2


class RoomCreate(BaseModel):
    property_id: uuid.UUID
    room_type_id: uuid.UUID
    number: str


class RoomRead(BaseModel):
    id: uuid.UUID
    number: str
    status: str
    room_type_id: uuid.UUID
    housekeeping_status: str
    model_config = {"from_attributes": True}


class TaxRuleCreate(BaseModel):
    property_id: uuid.UUID
    name: str
    rate: Decimal
    applies_to: str = "all"
    effective_from: date
    effective_to: date | None = None
    is_compound: bool = False
    sort_order: int = 0