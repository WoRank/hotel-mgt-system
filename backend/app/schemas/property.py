import uuid
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field


# ---- Property ----

class PropertyRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    name: str
    currency: str


# ---- RoomType ----

class RoomTypeRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    property_id: uuid.UUID
    name: str
    base_rate: Decimal
    capacity: int


# ---- Room ----

class RoomCreate(BaseModel):
    property_id: uuid.UUID
    room_type_id: uuid.UUID
    number: str = Field(min_length=1, max_length=20)
    status: str = "available"
    housekeeping_status: str = "clean"


class RoomUpdate(BaseModel):
    number: str | None = Field(default=None, min_length=1, max_length=20)
    room_type_id: uuid.UUID | None = None
    status: str | None = None
    housekeeping_status: str | None = None


class RoomRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    property_id: uuid.UUID
    room_type_id: uuid.UUID
    number: str
    status: str
    housekeeping_status: str