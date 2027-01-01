export type User = {
  id: string;
  email: string;
  full_name: string;
  role: string;
  is_active: boolean;
};

export type Room = {
  id: string;
  number: string;
  status: string;
  housekeeping_status: string;
  room_type_id: string;
};

export type RoomType = {
  id: string;
  property_id: string;
  name: string;
  base_rate: string;
};

export type Guest = {
  id: string;
  property_id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  id_type: string | null;
  id_number: string | null;
  nationality: string | null;
  date_of_birth: string | null;
  address: string | null;
  preferences: string | null;
  is_blacklisted: boolean;
  blacklist_reason: string | null;
  last_stay_at: string | null;
  total_stays: number;
  anonymised_at: string | null;
};

export type GuestStaySummary = {
  reservation_id: string;
  check_in_date: string;
  check_out_date: string;
  status: string;
  total_amount: string;
};

export type ReservationRoom = { room_id: string; rate: string };

export type ReservationStatus =
  | "pending"
  | "confirmed"
  | "checked_in"
  | "checked_out"
  | "cancelled"
  | "no_show";

export type Reservation = {
  id: string;
  guest_id: string;
  status: ReservationStatus;
  check_in_date: string;
  check_out_date: string;
  total_amount: string;
  rooms: ReservationRoom[];
};

export type FolioEntry = {
  id: string;
  entry_type: "charge" | "payment";
  description: string;
  amount: string;
  reference: string | null;
  reference_type: string | null;
  reference_id: string | null;
  posted_by?: string;
  posted_at: string;
};

export type Folio = {
  id: string;
  reservation_id: string;
  guest_id: string;
  status: "open" | "closed";
  balance: string;
  opened_at: string;
  closed_at: string | null;
  entries: FolioEntry[];
};

// ---- POS ----

export type PaymentMethod = "cash" | "card" | "mobile_money";

export type MenuCategory = {
  id: string;
  outlet_id: string;
  name: string;
  sort_order: number;
};

export type MenuItem = {
  id: string;
  outlet_id: string;
  category_id: string | null;
  name: string;
  price: string;
  is_active: boolean;
  available_for_room_service: boolean;
};

export type PosOrderLine = {
  id: string;
  menu_item_id: string;
  quantity: string;
  unit_price: string;
  line_total: string;
  notes: string | null;
};

export type PosPayment = {
  id: string;
  method: PaymentMethod;
  amount: string;
  reference: string | null;
  created_at: string;
};

export type PosOrder = {
  id: string;
  outlet_id: string;
  shift_id: string | null;
  order_type: string;
  table_number: string | null;
  room_id: string | null;
  guest_id: string | null;
  status: string;
  subtotal: string;
  tax_total: string;
  discount_total: string;
  total: string;
  created_by: string;
  created_at: string;
  confirmed_at: string | null;
  lines: PosOrderLine[];
  payments: PosPayment[];
};

export type OrderLineIn = {
  menu_item_id: string;
  quantity: string;
  notes?: string | null;
};

export type OrderCreate = {
  outlet_id: string;
  order_type: string;
  table_number?: string | null;
  room_id?: string | null;
  guest_id?: string | null;
  lines: OrderLineIn[];
};

// ---- Cashier shifts ----

export type CashierShift = {
  id: string;
  outlet_id: string;
  cashier_id: string;
  opening_float: string;
  closing_count: string | null;
  over_short: string | null;
  opened_at: string;
  closed_at: string | null;
  supervisor_id: string | null;
};

export type PaymentBreakdownRow = {
  method: string;
  count: number;
  total: string;
};

export type ShiftSummary = {
  shift_id: string;
  outlet_id: string;
  opened_at: string;
  closed_at: string | null;
  opening_float: string;
  closing_count: string | null;
  over_short: string | null;
  pos_payments: PaymentBreakdownRow[];
  folio_payments: PaymentBreakdownRow[];
  pos_total: string;
  folio_total: string;
  expected_cash: string;
  expected_total: string;
  counted_cash: string | null;
  cash_variance: string | null;
};

// ---- Inventory ----

export type StockItem = {
  id: string;
  property_id: string;
  name: string;
  unit: string;
  reorder_level: string;
  is_active: boolean;
  is_bar_item: boolean;
  bottle_size_ml: number | null;
  pour_size_ml: number | null;
  shelf_life_days: number | null;
};

export type StockMovement = {
  id: string;
  store_id: string;
  stock_item_id: string;
  movement_type: string;
  quantity: string;
  unit_cost: string | null;
  reference_type: string | null;
  reference_id: string | null;
  reason: string | null;
  created_by: string;
  created_at: string;
};

export type StockBalance = {
  store_id: string;
  stock_item_id: string;
  quantity: string;
};

export type RecipeLine = {
  id: string;
  stock_item_id: string;
  quantity: string;
};

export type Recipe = {
  id: string;
  menu_item_id: string;
  is_active: boolean;
  lines: RecipeLine[];
};

export type Store = {
  id: string;
  property_id: string;
  name: string;
  allow_negative_stock: boolean;
};

// ---- Procurement ----

export type Supplier = {
  id: string;
  property_id: string;
  name: string;
  contact_name: string | null;
  phone: string | null;
  email: string | null;
};

export type PurchaseOrderLine = {
  id: string;
  stock_item_id: string;
  quantity: string;
  unit_cost: string;
};

export type PurchaseOrder = {
  id: string;
  property_id: string;
  supplier_id: string;
  status: string;
  order_date: string;
  expected_date: string | null;
  created_by: string;
  created_at: string;
  lines: PurchaseOrderLine[];
};

export type GoodsReceivedNote = {
  id: string;
  purchase_order_id: string;
  store_id: string;
  received_by: string;
  received_at: string;
  notes: string | null;
};

// ---- Reports ----

export type MovementLedgerRow = {
  id: string;
  created_at: string;
  movement_type: string;
  quantity: string;
  unit_cost: string | null;
  reference_type: string | null;
  reference_id: string | null;
  reason: string | null;
  stock_item_id: string;
};

export type MovementLedgerReport = {
  store_id: string;
  date_from: string;
  date_to: string;
  rows: MovementLedgerRow[];
};

export type ConsumptionRow = {
  stock_item_id: string;
  stock_item_name: string;
  unit: string;
  consumed: string;
  unit_cost: string;
  consumed_value: string;
};

export type ConsumptionReport = {
  store_id: string;
  date_from: string;
  date_to: string;
  rows: ConsumptionRow[];
  total_value: string;
};

export type SlowMovingRow = {
  stock_item_id: string;
  stock_item_name: string;
  unit: string;
  quantity: string;
  unit_cost: string;
  value: string;
};

export type SlowMovingReport = {
  store_id: string;
  days: number;
  rows: SlowMovingRow[];
};

export type VarianceRow = {
  count_id: string;
  counted_at: string;
  stock_item_id: string;
  stock_item_name: string;
  system_quantity: string;
  counted_quantity: string;
  variance: string;
  variance_value: string;
};

export type VarianceReport = {
  store_id: string;
  rows: VarianceRow[];
  total_variance_value: string;
};

export type ValuationRow = {
  stock_item_id: string;
  stock_item_name: string;
  unit: string;
  quantity: string;
  unit_cost: string;
  total_value: string;
};

export type ValuationReport = {
  store_id: string;
  rows: ValuationRow[];
  total_value: string;
};

export type LowStockRow = {
  stock_item_id: string;
  stock_item_name: string;
  unit: string;
  balance: string;
  reorder_level: string;
  shortage: string;
};

export type TransferResult = {
  out_movement_id: string;
  in_movement_id: string;
};

export type BarBottle = {
  id: string;
  stock_item_id: string;
  store_id: string;
  status: "open" | "finished" | "discarded";
  initial_ml: string;
  remaining_ml: string;
  opened_at: string;
  expires_at: string | null;
  closed_at: string | null;
  closed_by: string | null;
  discard_reason: string | null;
};

export type OpenBottleWithItem = {
  id: string;
  stock_item_id: string;
  item_name: string;
  item_unit: string;
  store_id: string;
  status: string;
  initial_ml: string;
  remaining_ml: string;
  percent_left: number;
  opened_at: string;
  expires_at: string | null;
  is_expired: boolean;
  closed_at: string | null;
  discard_reason: string | null;
};

export type BarSummary = {
  open_bottles: number;
  sealed_items: number;
  expired_bottles: number;
  total_open_ml: string;
  total_poured_ml: string;
};

export type TrialBalanceRow = {
  code: string;
  name: string;
  type: string;
  department: string | null;
  debit: string;
  credit: string;
  balance: string;
};

export type IncomeStatementLine = {
  code: string;
  name: string;
  department: string | null;
  amount: string;
};

export type IncomeStatementReport = {
  date_from: string;
  date_to: string;
  revenue_lines: IncomeStatementLine[];
  expense_lines: IncomeStatementLine[];
  total_revenue: string;
  total_expense: string;
  net_income: string;
};


export type BalanceSheetLine = {
  code: string;
  name: string;
  amount: string;
};

export type BalanceSheetReport = {
  as_of: string;
  assets: BalanceSheetLine[];
  liabilities: BalanceSheetLine[];
  equity: BalanceSheetLine[];
  total_assets: string;
  total_liabilities: string;
  total_equity: string;
  retained_earnings: string;
  balanced: boolean;
};

export type DepartmentalPLRow = {
  department: string;
  revenue: string;
  expense: string;
  profit: string;
  margin_pct: number;
};

export type DepartmentalPLReport = {
  date_from: string;
  date_to: string;
  departments: DepartmentalPLRow[];
};

export type FinancialRatiosReport = {
  date_from: string;
  date_to: string;
  total_revenue: string;
  total_expense: string;
  net_income: string;
  gop_margin_pct: number;
  payroll: string;
  payroll_pct: number;
  cogs: string;
  cogs_pct: number;
  revpar: string;
};


export type IncomeStatement = { revenue: string; expense: string; net_income: string };

export type OccupancyReport = {
  property_id: string;
  date_from: string;
  date_to: string;
  room_nights_available: number;
  room_nights_sold: number;
  occupancy_pct: number;
  rooms_sold_today: number;
  rooms_available_today: number;
};

export type AdrReport = {
  property_id: string;
  date_from: string;
  date_to: string;
  room_revenue: string;
  room_nights_sold: number;
  adr: string;
};

export type RevParReport = {
  property_id: string;
  date_from: string;
  date_to: string;
  room_revenue: string;
  room_nights_available: number;
  revpar: string;
};

export type OutletSalesReport = {
  outlet_id: string;
  outlet_name: string;
  date_from: string;
  date_to: string;
  order_count: number;
  total_sales: string;
  average_spend: string;
};

export type DailyRevenueReport = {
  property_id: string;
  date: string;
  room_revenue: string;
  pos_revenue: string;
  total_revenue: string;
};

export type InventoryValuationRow = {
  stock_item_id: string;
  stock_item_name: string;
  unit: string;
  quantity: string;
  unit_cost: string;
  total_value: string;
};

export type InventoryValuationReport = {
  store_id: string;
  rows: InventoryValuationRow[];
  total_value: string;
};

export type DashboardSummary = {
  role: string;
  greeting: string;
  arrivals_today: number;
  departures_today: number;
  in_house: number;
  pending_reservations: number;
  rooms_total: number;
  rooms_available: number;
  rooms_occupied: number;
  rooms_dirty: number;
  open_shifts: number;
  pos_orders_today: number;
  pos_revenue_today: string;
  low_stock_items: number;
  bar_open_bottles: number;
  bar_expired_bottles: number;
  revenue_mtd: string;
  expense_mtd: string;
  net_income_mtd: string;
  occupancy_pct: number;
  adr: string;
  revpar: string;
};

export type CreateUser = {
  email: string;
  full_name: string;
  password: string;
  role: string;
  is_active: boolean;
};