import uuid
from datetime import date
from decimal import Decimal

from pydantic import BaseModel


class OccupancyReport(BaseModel):
    property_id: uuid.UUID
    date_from: date
    date_to: date
    room_nights_available: int
    room_nights_sold: int
    occupancy_pct: float
    rooms_sold_today: int
    rooms_available_today: int


class AdrReport(BaseModel):
    property_id: uuid.UUID
    date_from: date
    date_to: date
    room_revenue: Decimal
    room_nights_sold: int
    adr: Decimal


class RevParReport(BaseModel):
    property_id: uuid.UUID
    date_from: date
    date_to: date
    room_revenue: Decimal
    room_nights_available: int
    revpar: Decimal


class OutletSalesReport(BaseModel):
    outlet_id: uuid.UUID
    outlet_name: str
    date_from: date
    date_to: date
    order_count: int
    total_sales: Decimal
    average_spend: Decimal


class DailyRevenueReport(BaseModel):
    property_id: uuid.UUID
    date: date
    room_revenue: Decimal
    pos_revenue: Decimal
    total_revenue: Decimal


class InventoryValuationRow(BaseModel):
    stock_item_id: uuid.UUID
    stock_item_name: str
    unit: str
    quantity: Decimal
    unit_cost: Decimal
    total_value: Decimal


class InventoryValuationReport(BaseModel):
    store_id: uuid.UUID
    rows: list[InventoryValuationRow]
    total_value: Decimal

class TrialBalanceRow(BaseModel):
    code: str
    name: str
    type: str
    department: str | None
    debit: Decimal
    credit: Decimal
    balance: Decimal


class IncomeStatementLine(BaseModel):
    code: str
    name: str
    department: str | None
    amount: Decimal


class IncomeStatementReport(BaseModel):
    date_from: date
    date_to: date
    revenue_lines: list[IncomeStatementLine]
    expense_lines: list[IncomeStatementLine]
    total_revenue: Decimal
    total_expense: Decimal
    net_income: Decimal


class BalanceSheetLine(BaseModel):
    code: str
    name: str
    amount: Decimal


class BalanceSheetReport(BaseModel):
    as_of: date
    assets: list[BalanceSheetLine]
    liabilities: list[BalanceSheetLine]
    equity: list[BalanceSheetLine]
    total_assets: Decimal
    total_liabilities: Decimal
    total_equity: Decimal
    retained_earnings: Decimal
    balanced: bool


class DepartmentalPLRow(BaseModel):
    department: str
    revenue: Decimal
    expense: Decimal
    profit: Decimal
    margin_pct: float


class DepartmentalPLReport(BaseModel):
    date_from: date
    date_to: date
    departments: list[DepartmentalPLRow]


class FinancialRatiosReport(BaseModel):
    date_from: date
    date_to: date
    total_revenue: Decimal
    total_expense: Decimal
    net_income: Decimal
    gop_margin_pct: float
    payroll: Decimal
    payroll_pct: float
    cogs: Decimal
    cogs_pct: float
    revpar: Decimal