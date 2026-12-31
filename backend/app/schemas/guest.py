import uuid
from pydantic import BaseModel


class GuestCreate(BaseModel):
    property_id: uuid.UUID
    full_name: str
    email: str | None = None
    phone: str | None = None
    id_type: str | None = None
    id_number: str | None = None


class GuestRead(BaseModel):
    id: uuid.UUID
    full_name: str
    email: str | None
    phone: str | None

    model_config = {"from_attributes": True}