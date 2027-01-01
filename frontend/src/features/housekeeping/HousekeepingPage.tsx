import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api, apiErrorMessage } from "../../lib/api";
import type { Room } from "../../types/api";
import { Button } from "../../components/ui";

const FLOW: Record<string, string[]> = {
  dirty: ["cleaning", "clean", "out_of_order"],
  cleaning: ["clean", "dirty"],
  clean: ["inspected", "dirty"],
  inspected: ["dirty"],
  out_of_order: ["clean", "dirty"],
  out_of_service: ["clean", "dirty"],
};

const STATUS_ORDER = [
  "dirty", "cleaning", "clean", "inspected", "out_of_order", "out_of_service",
] as const;

const STATUS_LABELS: Record<string, string> = {
  dirty: "Dirty",
  cleaning: "Cleaning",
  clean: "Clean",
  inspected: "Inspected",
  out_of_order: "Out of order",
  out_of_service: "Out of service",
};

export function HousekeepingPage({ propertyId }: { propertyId: string }) {
  const qc = useQueryClient();
  const [err, setErr] = useState("");

  const rooms = useQuery({
    queryKey: ["rooms", propertyId],
    queryFn: async () =>
      (await api.get<Room[]>("/api/v1/rooms", {
        params: { property_id: propertyId },
      })).data,
  });

  const update = useMutation({
    mutationFn: async ({ roomId, status }: { roomId: string; status: string }) =>
      (await api.patch(`/api/v1/housekeeping/rooms/${roomId}/status`, {
        housekeeping_status: status,
        notes: `Set to ${status} from housekeeping board`,
      })).data,
    onSuccess: () => {
      setErr("");
      qc.invalidateQueries({ queryKey: ["rooms", propertyId] });
    },
    onError: (e) => setErr(apiErrorMessage(e)),
  });

  const byStatus = (status: string) =>
    rooms.data?.filter((r) => r.housekeeping_status === status) ?? [];

  return (
    <div>
      <h1 className="text-2xl font-semibold mb-4">Housekeeping</h1>
      {err && (
        <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded p-2 mb-4">
          {err}
        </p>
      )}

      {STATUS_ORDER.map((status) => {
        const group = byStatus(status);
        return (
          <div key={status} className="mb-6">
            <h2 className="text-lg font-medium mb-2">
              {STATUS_LABELS[status]} ({group.length})
            </h2>
            {group.length === 0 ? (
              <p className="text-sm text-slate-400 mb-3">No rooms.</p>
            ) : (
              <div className="grid grid-cols-4 gap-2">
                {group.map((room) => (
                  <div key={room.id} className="bg-white rounded shadow p-3">
                    <div className="font-medium">Room {room.number}</div>
                    <div className="text-xs text-slate-500 mb-2">{room.status}</div>
                    <div className="flex gap-1 flex-wrap">
                      {(FLOW[status] ?? []).map((next) => (
                        <Button key={next}
                          onClick={() => update.mutate({ roomId: room.id, status: next })}
                          disabled={update.isPending}
                          className="!text-xs !px-2 !py-1">
                          → {STATUS_LABELS[next] ?? next}
                        </Button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}