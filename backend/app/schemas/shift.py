import uuid
from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field


class ShiftOpen(BaseModel):
    outlet_id: uuid.UUID
    opening_float: Decimal = Field(ge=0)


class ShiftClose(BaseModel):
    closing_count: Decimal = Field(ge=0)
    notes: str | None = None


class ShiftRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    outlet_id: uuid.UUID
    cashier_id: uuid.UUID
    opening_float: Decimal
    closing_count: Decimal | None
    over_short: Decimal | None
    opened_at: datetime
    closed_at: datetime | None
    supervisor_id: uuid.UUID | None


class PaymentBreakdownRow(BaseModel):
    method: str
    count: int
    total: Decimal


class ShiftSummary(BaseModel):
    shift_id: uuid.UUID
    outlet_id: uuid.UUID
    opened_at: datetime
    closed_at: datetime | None
    opening_float: Decimal
    closing_count: Decimal | None
    over_short: Decimal | None
    pos_payments: list[PaymentBreakdownRow]
    folio_payments: list[PaymentBreakdownRow]
    pos_total: Decimal
    folio_total: Decimal
    expected_cash: Decimal
    expected_total: Decimal
    counted_cash: Decimal | None
    cash_variance: Decimal | None