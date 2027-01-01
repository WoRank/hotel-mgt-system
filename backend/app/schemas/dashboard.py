from decimal import Decimal

from pydantic import BaseModel


class DashboardSummary(BaseModel):
    role: str
    greeting: str
    # Front desk / general
    arrivals_today: int = 0
    departures_today: int = 0
    in_house: int = 0
    pending_reservations: int = 0
    rooms_total: int = 0
    rooms_available: int = 0
    rooms_occupied: int = 0
    rooms_dirty: int = 0
    # F&B
    open_shifts: int = 0
    pos_orders_today: int = 0
    pos_revenue_today: Decimal = Decimal("0")
    # Inventory
    low_stock_items: int = 0
    bar_open_bottles: int = 0
    bar_expired_bottles: int = 0
    # Finance
    revenue_mtd: Decimal = Decimal("0")
    expense_mtd: Decimal = Decimal("0")
    net_income_mtd: Decimal = Decimal("0")
    occupancy_pct: float = 0.0
    adr: Decimal = Decimal("0")
    revpar: Decimal = Decimal("0")