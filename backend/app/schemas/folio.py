import uuid
from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict


class FolioEntryRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    entry_type: str
    description: str
    amount: Decimal
    reference: str | None = None
    reference_type: str | None
    reference_id: uuid.UUID | None
    posted_by: uuid.UUID
    posted_at: datetime

class FolioRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    reservation_id: uuid.UUID
    guest_id: uuid.UUID
    status: str
    balance: Decimal
    opened_at: datetime
    closed_at: datetime | None
    entries: list[FolioEntryRead] = []


class FolioPaymentCreate(BaseModel):
    amount: Decimal
    method: str
    reference: str | None = None