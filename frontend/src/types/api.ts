export type User = { id: string; email: string; full_name: string; role: string; is_active: boolean };
export type Room = { id: string; number: string; status: string; room_type_id: string };
export type Guest = { id: string; full_name: string; email: string | null; phone: string | null };
export type ReservationRoom = { room_id: string; rate: string };
export type Reservation = {
  id: string; guest_id: string; status: string;
  check_in_date: string; check_out_date: string; total_amount: string;
  rooms: ReservationRoom[];
};