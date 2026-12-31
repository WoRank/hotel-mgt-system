import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import { api, apiErrorMessage } from "../../lib/api";
import type { Guest, Room } from "../../types/api";
import { Button, ErrorText, Input, Label } from "../../components/ui";

const PROPERTY_ID = "00000000-0000-0000-0000-000000000001";

export function NewReservationPage() {
  const nav = useNavigate();
  const [guestId, setGuestId] = useState("");
  const [roomId, setRoomId] = useState("");
  const [checkIn, setCheckIn] = useState("");
  const [checkOut, setCheckOut] = useState("");
  const [rate, setRate] = useState("500.00");
  const [error, setError] = useState<string | null>(null);

  const guests = useQuery({
    queryKey: ["guests"],
    queryFn: async () => (await api.get<Guest[]>("/api/v1/guests")).data,
  });
  const rooms = useQuery({
    queryKey: ["rooms"],
    queryFn: async () => (await api.get<Room[]>("/api/v1/rooms")).data,
  });

  const create = useMutation({
    mutationFn: async () =>
      (await api.post("/api/v1/reservations", {
        property_id: PROPERTY_ID,
        guest_id: guestId,
        check_in_date: checkIn,
        check_out_date: checkOut,
        rooms: [{ room_id: roomId, rate }],
      })).data,
    onSuccess: () => nav("/reservations"),
    onError: (e) => setError(apiErrorMessage(e)),
  });

  return (
    <div className="max-w-xl">
      <h1 className="text-2xl font-semibold mb-4">New reservation</h1>
      <div className="space-y-4 bg-white p-6 rounded shadow">
        <div>
          <Label>Guest</Label>
          <select
            className="w-full border border-slate-300 rounded px-3 py-2 text-sm"
            value={guestId}
            onChange={(e) => setGuestId(e.target.value)}
          >
            <option value="">Select a guest…</option>
            {guests.data?.map((g) => (
              <option key={g.id} value={g.id}>{g.full_name}</option>
            ))}
          </select>
        </div>
        <div>
          <Label>Room</Label>
          <select
            className="w-full border border-slate-300 rounded px-3 py-2 text-sm"
            value={roomId}
            onChange={(e) => setRoomId(e.target.value)}
          >
            <option value="">Select a room…</option>
            {rooms.data?.map((r) => (
              <option key={r.id} value={r.id}>Room {r.number}</option>
            ))}
          </select>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div><Label>Check-in</Label><Input type="date" value={checkIn} onChange={(e) => setCheckIn(e.target.value)} /></div>
          <div><Label>Check-out</Label><Input type="date" value={checkOut} onChange={(e) => setCheckOut(e.target.value)} /></div>
        </div>
        <div><Label>Rate (GHS)</Label><Input value={rate} onChange={(e) => setRate(e.target.value)} /></div>
        {error && <ErrorText>{error}</ErrorText>}
        <Button
          onClick={() => create.mutate()}
          disabled={!guestId || !roomId || !checkIn || !checkOut || create.isPending}
        >
          {create.isPending ? "Creating…" : "Create reservation"}
        </Button>
      </div>
    </div>
  );
}