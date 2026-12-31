import { useQuery } from "@tanstack/react-query";
import { api } from "../../lib/api";
import type { Room } from "../../types/api";

export function RoomsPage() {
  const { data, isLoading, error } = useQuery({
    queryKey: ["rooms"],
    queryFn: async () => (await api.get<Room[]>("/api/v1/rooms")).data,
  });

  if (isLoading) return <p>Loading rooms…</p>;
  if (error) return <p className="text-red-600">Failed to load rooms.</p>;

  return (
    <div>
      <h1 className="text-2xl font-semibold mb-4">Rooms</h1>
      <table className="w-full bg-white rounded shadow text-sm">
        <thead className="bg-slate-100 text-left">
          <tr>
            <th className="p-3">Number</th>
            <th className="p-3">Status</th>
            <th className="p-3">Room type</th>
          </tr>
        </thead>
        <tbody>
          {data?.map((r) => (
            <tr key={r.id} className="border-t">
              <td className="p-3 font-mono">{r.number}</td>
              <td className="p-3">{r.status}</td>
              <td className="p-3 font-mono text-xs">{r.room_type_id}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}