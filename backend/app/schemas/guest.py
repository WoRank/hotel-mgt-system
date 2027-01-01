import uuid
from datetime import date, datetime

from pydantic import BaseModel, ConfigDict, Field


class GuestCreate(BaseModel):
    property_id: uuid.UUID
    full_name: str = Field(min_length=1, max_length=200)
    email: str | None = None
    phone: str | None = None
    id_type: str | None = None
    id_number: str | None = None
    nationality: str | None = None
    date_of_birth: date | None = None
    address: str | None = None
    preferences: str | None = None


class GuestUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=1, max_length=200)
    email: str | None = None
    phone: str | None = None
    id_type: str | None = None
    id_number: str | None = None
    nationality: str | None = None
    date_of_birth: date | None = None
    address: str | None = None
    preferences: str | None = None


class GuestRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    property_id: uuid.UUID
    full_name: str
    email: str | None
    phone: str | None
    id_type: str | None
    id_number: str | None
    nationality: str | None
    date_of_birth: date | None
    address: str | None
    preferences: str | None
    is_blacklisted: bool
    blacklist_reason: str | None
    last_stay_at: datetime | None
    total_stays: int
    anonymised_at: datetime | None


class GuestBlacklistUpdate(BaseModel):
    is_blacklisted: bool
    reason: str | None = None


class GuestStaySummary(BaseModel):
    reservation_id: uuid.UUID
    check_in_date: date
    check_out_date: date
    status: str
    total_amount: str