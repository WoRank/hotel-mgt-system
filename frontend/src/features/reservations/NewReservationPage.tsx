import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { useState } from "react";
import { api, apiErrorMessage } from "../../lib/api";
import type { Guest, Room, Reservation } from "../../types/api";
import { Button, ErrorText, Input, Label } from "../../components/ui";

type RoomLine = { room_id: string; rate: string };

export function NewReservationPage({ propertyId }: { propertyId: string }) {
  const qc = useQueryClient();
  const nav = useNavigate();
  const [err, setErr] = useState("");

  const guests = useQuery({
    queryKey: ["guests", propertyId],
    queryFn: async () =>
      (await api.get<Guest[]>("/api/v1/guests", {
        params: { property_id: propertyId },
      })).data,
  });

  const rooms = useQuery({
    queryKey: ["rooms", propertyId],
    queryFn: async () =>
      (await api.get<Room[]>("/api/v1/rooms", {
        params: { property_id: propertyId },
      })).data,
  });

  const [form, setForm] = useState({
    guest_id: "",
    check_in_date: "",
    check_out_date: "",
    rooms: [] as RoomLine[],
  });

  function addRoomLine() {
    setForm((f) => ({
      ...f,
      rooms: [...f.rooms, { room_id: "", rate: "" }],
    }));
  }

  function setRoomLine(i: number, patch: Partial<RoomLine>) {
    setForm((f) => ({
      ...f,
      rooms: f.rooms.map((r, idx) => (idx === i ? { ...r, ...patch } : r)),
    }));
  }

  function removeRoomLine(i: number) {
    setForm((f) => ({ ...f, rooms: f.rooms.filter((_, idx) => idx !== i) }));
  }

  const createReservation = useMutation({
    mutationFn: async () =>
      (await api.post<Reservation>("/api/v1/reservations", {
        property_id: propertyId,
        guest_id: form.guest_id,
        check_in_date: form.check_in_date,
        check_out_date: form.check_out_date,
        rooms: form.rooms,
      })).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["reservations"] });
      nav("/reservations");
    },
    onError: (e) => setErr(apiErrorMessage(e)),
  });

  function submit() {
    if (!form.guest_id || !form.check_in_date || !form.check_out_date || form.rooms.length === 0) {
      setErr("Guest, dates, and at least one room are required");
      return;
    }
    createReservation.mutate();
  }

  return (
    <div>
      <h1 className="text-2xl font-semibold mb-4">New reservation</h1>

      {err && <ErrorText>{err}</ErrorText>}

      <div className="bg-white rounded shadow p-4 mb-6">
        <div className="grid grid-cols-3 gap-3">
          <div>
            <Label>Guest</Label>
            <select
              value={form.guest_id}
              onChange={(e) => setForm({ ...form, guest_id: e.target.value })}
              className="w-full border rounded px-2 py-1 text-sm">
              <option value="">Select guest…</option>
              {guests.isLoading && <option disabled>Loading guests…</option>}
              {guests.data?.map((g) => (
                <option key={g.id} value={g.id}>{g.full_name}</option>
              ))}
            </select>
            {guests.data?.length === 0 && (
              <p className="text-xs text-slate-500 mt-1">No guests yet — add one from the Guests page.</p>
            )}
          </div>

          <div>
            <Label>Check-in</Label>
            <Input type="date" value={form.check_in_date}
              onChange={(e) => setForm({ ...form, check_in_date: e.target.value })} />
          </div>

          <div>
            <Label>Check-out</Label>
            <Input type="date" value={form.check_out_date}
              onChange={(e) => setForm({ ...form, check_out_date: e.target.value })} />
          </div>
        </div>
      </div>

      <div className="bg-white rounded shadow p-4 mb-6">
        <div className="flex justify-between items-center mb-2">
          <h2 className="font-medium">Rooms</h2>
          <Button onClick={addRoomLine}>+ Add room</Button>
        </div>
        {form.rooms.length === 0 && (
          <p className="text-sm text-slate-500">No rooms yet. Click "Add room".</p>
        )}
        {form.rooms.map((r, i) => (
          <div key={i} className="grid grid-cols-3 gap-2 mb-2 items-center">
            <select
              value={r.room_id}
              onChange={(e) => setRoomLine(i, { room_id: e.target.value })}
              className="border rounded px-2 py-1 text-sm">
              <option value="">Select room…</option>
              {rooms.isLoading && <option disabled>Loading rooms…</option>}
              {rooms.data?.map((room) => (
                <option key={room.id} value={room.id}>
                  {room.number} — {room.status}
                </option>
              ))}
            </select>
            <input
              type="number" step="0.01" placeholder="Rate"
              value={r.rate}
              onChange={(e) => setRoomLine(i, { rate: e.target.value })}
              className="border rounded px-2 py-1 text-sm" />
            <button onClick={() => removeRoomLine(i)}
              className="text-sm text-red-600 hover:underline text-left">Remove</button>
          </div>
        ))}
      </div>

      <Button onClick={submit} disabled={createReservation.isPending}>
        {createReservation.isPending ? "Creating…" : "Create reservation"}
      </Button>
    </div>
  );
}