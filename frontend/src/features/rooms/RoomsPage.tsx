import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api, apiErrorMessage } from "../../lib/api";
import type { Room, RoomType } from "../../types/api";
import { Button, ErrorText, Input, Label } from "../../components/ui";

export function RoomsPage({ propertyId }: { propertyId: string }) {
  const qc = useQueryClient();
  const [err, setErr] = useState("");
  const [editing, setEditing] = useState<Room | null>(null);
  const [form, setForm] = useState({
    number: "",
    room_type_id: "",
    status: "available",
    housekeeping_status: "clean",
  });

  const rooms = useQuery({
    queryKey: ["rooms", propertyId],
    queryFn: async () =>
      (await api.get<Room[]>("/api/v1/rooms", {
        params: { property_id: propertyId },
      })).data,
  });

  const roomTypes = useQuery({
    queryKey: ["room-types", propertyId],
    queryFn: async () =>
      (await api.get<RoomType[]>("/api/v1/room-types", {
        params: { property_id: propertyId },
      })).data,
  });

  function resetForm() {
    setEditing(null);
    setForm({
      number: "",
      room_type_id: roomTypes.data?.[0]?.id ?? "",
      status: "available",
      housekeeping_status: "clean",
    });
  }

  function startEdit(room: Room) {
    setEditing(room);
    setForm({
      number: room.number,
      room_type_id: room.room_type_id,
      status: room.status,
      housekeeping_status: room.housekeeping_status,
    });
  }

  const createRoom = useMutation({
    mutationFn: async () =>
      (await api.post<Room>("/api/v1/rooms", {
        property_id: propertyId,
        room_type_id: form.room_type_id,
        number: form.number,
        status: form.status,
        housekeeping_status: form.housekeeping_status,
      })).data,
    onSuccess: () => {
      setErr("");
      resetForm();
      qc.invalidateQueries({ queryKey: ["rooms", propertyId] });
    },
    onError: (e) => setErr(apiErrorMessage(e)),
  });

  const updateRoom = useMutation({
    mutationFn: async () =>
      (await api.patch<Room>(`/api/v1/rooms/${editing!.id}`, {
        number: form.number,
        room_type_id: form.room_type_id,
        status: form.status,
        housekeeping_status: form.housekeeping_status,
      })).data,
    onSuccess: () => {
      setErr("");
      resetForm();
      qc.invalidateQueries({ queryKey: ["rooms", propertyId] });
    },
    onError: (e) => setErr(apiErrorMessage(e)),
  });

  const deleteRoom = useMutation({
    mutationFn: async (id: string) =>
      (await api.delete(`/api/v1/rooms/${id}`)).data,
    onSuccess: () => {
      setErr("");
      qc.invalidateQueries({ queryKey: ["rooms", propertyId] });
    },
    onError: (e) => setErr(apiErrorMessage(e)),
  });

  const busy =
    createRoom.isPending || updateRoom.isPending || deleteRoom.isPending;

  function submit() {
    if (!form.number || !form.room_type_id) {
      setErr("Room number and room type are required");
      return;
    }
    if (editing) updateRoom.mutate();
    else createRoom.mutate();
  }

  const roomTypeById = new Map(roomTypes.data?.map((rt) => [rt.id, rt]) ?? []);

  return (
    <div>
      <h1 className="text-2xl font-semibold mb-4">Rooms</h1>

      {err && <ErrorText>{err}</ErrorText>}

      {/* Create / edit form */}
      <div className="bg-white rounded shadow p-4 mb-6">
        <h2 className="font-medium mb-2">
          {editing ? `Edit room ${editing.number}` : "Add room"}
        </h2>
        <div className="grid grid-cols-5 gap-2 items-end">
          <div>
            <Label>Number</Label>
            <Input value={form.number}
              onChange={(e) => setForm({ ...form, number: e.target.value })} />
          </div>
          <div>
            <Label>Room type</Label>
            <select value={form.room_type_id}
              onChange={(e) => setForm({ ...form, room_type_id: e.target.value })}
              className="w-full border rounded px-2 py-1 text-sm">
              <option value="">Select…</option>
              {roomTypes.data?.map((rt) => (
                <option key={rt.id} value={rt.id}>{rt.name}</option>
              ))}
            </select>
          </div>
          <div>
            <Label>Status</Label>
            <select value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value })}
              className="w-full border rounded px-2 py-1 text-sm">
              <option value="available">available</option>
              <option value="reserved">reserved</option>
              <option value="occupied">occupied</option>
            </select>
          </div>
          <div>
            <Label>Housekeeping</Label>
            <select value={form.housekeeping_status}
              onChange={(e) => setForm({ ...form, housekeeping_status: e.target.value })}
              className="w-full border rounded px-2 py-1 text-sm">
              <option value="clean">clean</option>
              <option value="dirty">dirty</option>
              <option value="cleaning">cleaning</option>
              <option value="inspected">inspected</option>
              <option value="out_of_order">out_of_order</option>
              <option value="out_of_service">out_of_service</option>
            </select>
          </div>
          <div className="flex gap-2">
            <Button onClick={submit} disabled={busy}>
              {createRoom.isPending || updateRoom.isPending
                ? "Saving…"
                : editing ? "Save" : "Add"}
            </Button>
            {editing && (
              <Button onClick={resetForm} className="bg-slate-500 hover:bg-slate-400">
                Cancel
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* List */}
      <table className="w-full bg-white rounded shadow text-sm">
        <thead className="bg-slate-100 text-left">
          <tr>
            <th className="p-3">Number</th>
            <th className="p-3">Room type</th>
            <th className="p-3">Status</th>
            <th className="p-3">Housekeeping</th>
            <th className="p-3" />
          </tr>
        </thead>
        <tbody>
          {rooms.isLoading && (
            <tr><td className="p-3 text-slate-500" colSpan={5}>Loading rooms…</td></tr>
          )}
          {rooms.data?.length === 0 && (
            <tr><td className="p-3 text-slate-500" colSpan={5}>No rooms yet.</td></tr>
          )}
          {rooms.data?.map((r) => (
            <tr key={r.id} className="border-t">
              <td className="p-3 font-mono">{r.number}</td>
              <td className="p-3">
                {roomTypeById.get(r.room_type_id)?.name ?? "—"}
              </td>
              <td className="p-3">
                <span className={
                  r.status === "occupied" ? "text-blue-700" :
                  r.status === "reserved" ? "text-amber-700" : "text-slate-700"
                }>{r.status}</span>
              </td>
              <td className="p-3">
                <span className={
                  r.housekeeping_status === "dirty" ? "text-red-600" :
                  r.housekeeping_status === "out_of_order" || r.housekeeping_status === "out_of_service"
                    ? "text-red-700 font-medium" :
                  r.housekeeping_status === "clean" || r.housekeeping_status === "inspected"
                    ? "text-green-700" : "text-slate-700"
                }>{r.housekeeping_status}</span>
              </td>
              <td className="p-3">
                <div className="flex gap-2">
                  <button onClick={() => startEdit(r)}
                    className="text-sm text-slate-600 hover:underline">Edit</button>
                  <button onClick={() => {
                    if (confirm(`Delete room ${r.number}?`)) deleteRoom.mutate(r.id);
                  }}
                    className="text-sm text-red-600 hover:underline">Delete</button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}