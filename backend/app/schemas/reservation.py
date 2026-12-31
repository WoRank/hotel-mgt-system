import uuid
from datetime import date
from decimal import Decimal
from pydantic import BaseModel, field_validator


class ReservationRoomIn(BaseModel):
    room_id: uuid.UUID
    rate: Decimal


class ReservationCreate(BaseModel):
    property_id: uuid.UUID
    guest_id: uuid.UUID
    check_in_date: date
    check_out_date: date
    rooms: list[ReservationRoomIn]

    @field_validator("check_out_date")
    @classmethod
    def _dates_ordered(cls, v, info):
        ci = info.data.get("check_in_date")
        if ci and v <= ci:
            raise ValueError("check_out_date must be after check_in_date")
        return v


class ReservationRead(BaseModel):
    id: uuid.UUID
    guest_id: uuid.UUID
    status: str
    check_in_date: date
    check_out_date: date
    total_amount: Decimal
    rooms: list[ReservationRoomIn]

    model_config = {"from_attributes": True}