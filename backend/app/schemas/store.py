import uuid

from pydantic import BaseModel, ConfigDict, Field


class StoreCreate(BaseModel):
    property_id: uuid.UUID
    name: str = Field(min_length=1, max_length=150)
    allow_negative_stock: bool = False


class StoreUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=150)
    allow_negative_stock: bool | None = None


class StoreRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    property_id: uuid.UUID
    name: str
    allow_negative_stock: bool