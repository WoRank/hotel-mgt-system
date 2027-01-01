import uuid
from datetime import date
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field


class AccountCreate(BaseModel):
    code: str
    name: str
    type: str  # asset | liability | equity | revenue | expense
    department: str | None = None
    parent_id: uuid.UUID | None = None


class AccountRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    code: str
    name: str
    type: str
    department: str | None
    is_active: bool


class JournalLineIn(BaseModel):
    account_code: str
    debit: Decimal = Decimal("0")
    credit: Decimal = Decimal("0")
    department: str | None = None


class JournalPost(BaseModel):
    entry_date: date
    description: str
    lines: list[JournalLineIn] = Field(min_length=2)
    reference_type: str | None = None
    reference_id: uuid.UUID | None = None


class TrialBalanceRow(BaseModel):
    code: str
    name: str
    type: str
    debit: Decimal
    credit: Decimal
    balance: Decimal


class IncomeStatement(BaseModel):
    revenue: Decimal
    expense: Decimal
    net_income: Decimal


class ArInvoiceCreate(BaseModel):
    property_id: uuid.UUID
    customer_name: str
    customer_type: str = "corporate"
    invoice_date: date
    due_date: date
    total_amount: Decimal


class ArInvoiceRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    property_id: uuid.UUID
    customer_name: str
    customer_type: str
    invoice_date: date
    due_date: date
    total_amount: Decimal
    paid_amount: Decimal
    status: str


class ApBillCreate(BaseModel):
    property_id: uuid.UUID
    supplier_id: uuid.UUID | None = None
    vendor_name: str
    bill_date: date
    due_date: date
    total_amount: Decimal
    department: str | None = None


class ApBillRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    property_id: uuid.UUID
    supplier_id: uuid.UUID | None
    vendor_name: str
    bill_date: date
    due_date: date
    total_amount: Decimal
    paid_amount: Decimal
    status: str
    department: str | None