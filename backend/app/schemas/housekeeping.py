import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict

HousekeepingStatus = Literal[
    "dirty", "cleaning", "clean", "inspected",
    "out_of_order", "out_of_service",
]


class HousekeepingUpdate(BaseModel):
    housekeeping_status: HousekeepingStatus
    notes: str | None = None


class HousekeepingRecordRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    room_id: uuid.UUID
    from_status: str
    to_status: str
    changed_by: uuid.UUID
    notes: str | None
    changed_at: datetime