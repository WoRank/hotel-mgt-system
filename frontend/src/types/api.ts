export type User = { id: string; email: string; full_name: string; role: string; is_active: boolean };
export type Room = { id: string; number: string; status: string; room_type_id: string };
export type Guest = { id: string; full_name: string; email: string | null; phone: string | null };
export type ReservationRoom = { room_id: string; rate: string };
export type Reservation = {
  id: string; guest_id: string; status: string;
  check_in_date: string; check_out_date: string; total_amount: string;
  rooms: ReservationRoom[];
};

// ---- Phase 2: POS ----
export type MenuCategory = { id: string; outlet_id: string; name: string; sort_order: number };
export type MenuItem = {
  id: string; outlet_id: string; category_id: string | null; name: string;
  price: string; is_active: boolean; available_for_room_service: boolean;
};
export type PosOrderLine = {
  id: string; menu_item_id: string; quantity: string;
  unit_price: string; line_total: string; notes: string | null;
};
export type PosPayment = {
  id: string; method: string; amount: string; reference: string | null; created_at: string;
};
export type PosOrder = {
  id: string; outlet_id: string; shift_id: string | null; order_type: string;
  table_number: string | null; room_id: string | null; guest_id: string | null;
  status: string; subtotal: string; tax_total: string; discount_total: string;
  total: string; created_by: string; created_at: string; confirmed_at: string | null;
  lines: PosOrderLine[]; payments: PosPayment[];
};
export type OrderLineIn = { menu_item_id: string; quantity: string; notes?: string | null };
export type OrderCreate = {
  outlet_id: string; order_type: string; table_number?: string | null;
  room_id?: string | null; guest_id?: string | null; lines: OrderLineIn[];
};

// ---- Phase 2: Inventory ----
export type StockItem = {
  id: string; property_id: string; name: string; unit: string;
  reorder_level: string; is_active: boolean;
};
export type StockMovement = {
  id: string; store_id: string; stock_item_id: string; movement_type: string;
  quantity: string; reference_type: string | null; reference_id: string | null;
  reason: string | null; created_by: string; created_at: string;
};
export type StockBalance = { store_id: string; stock_item_id: string; quantity: string };

// ---- Phase 2: Procurement ----
export type Supplier = {
  id: string; property_id: string; name: string;
  contact_name: string | null; phone: string | null; email: string | null;
};
export type PurchaseOrderLine = { id: string; stock_item_id: string; quantity: string; unit_cost: string };
export type PurchaseOrder = {
  id: string; property_id: string; supplier_id: string; status: string;
  order_date: string; expected_date: string | null;
  created_by: string; created_at: string; lines: PurchaseOrderLine[];
};
export type GoodsReceivedNote = {
  id: string; purchase_order_id: string; store_id: string;
  received_by: string; received_at: string; notes: string | null;
};

export type RecipeLine = {
  id: string; stock_item_id: string; quantity: string;
};
export type Recipe = {
  id: string; menu_item_id: string; is_active: boolean; lines: RecipeLine[];
};