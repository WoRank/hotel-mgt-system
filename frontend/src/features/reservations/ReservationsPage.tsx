import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, apiErrorMessage } from "../../lib/api";
import type { Reservation } from "../../types/api";
import { Button } from "../../components/ui";

export function ReservationsPage() {
  const qc = useQueryClient();

  // NOTE: backend has no list endpoint yet — see Known Gaps.
  // This page assumes GET /api/v1/reservations will be added; until then
  // it renders an empty state gracefully.
  const { data, isError } = useQuery({
    queryKey: ["reservations"],
    queryFn: async () => (await api.get<Reservation[]>("/api/v1/reservations")).data,
    retry: false,
  });

  const checkin = useMutation({
    mutationFn: async (id: string) => api.post(`/api/v1/reservations/${id}/check-in`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["reservations"] }),
  });
  const checkout = useMutation({
    mutationFn: async (id: string) => api.post(`/api/v1/reservations/${id}/check-out`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["reservations"] }),
  });

  return (
    <div>
      <div className="flex justify-between items-center mb-4">
        <h1 className="text-2xl font-semibold">Reservations</h1>
        <Link to="/reservations/new" className="px-4 py-2 rounded bg-slate-900 text-white text-sm">
          New reservation
        </Link>
      </div>

      {isError && (
        <p className="text-sm text-amber-700 bg-amber-50 border border-amber-200 p-3 rounded mb-4">
          The reservation list endpoint is not yet implemented on the backend.
          You can still create reservations via <strong>New reservation</strong>.
        </p>
      )}

      {data && data.length === 0 && <p className="text-slate-500">No reservations yet.</p>}

      {data && data.length > 0 && (
        <table className="w-full bg-white rounded shadow text-sm">
          <thead className="bg-slate-100 text-left">
            <tr>
              <th className="p-3">Status</th>
              <th className="p-3">Check-in</th>
              <th className="p-3">Check-out</th>
              <th className="p-3">Total</th>
              <th className="p-3"></th>
            </tr>
          </thead>
          <tbody>
            {data.map((r) => (
              <tr key={r.id} className="border-t">
                <td className="p-3">{r.status}</td>
                <td className="p-3">{r.check_in_date}</td>
                <td className="p-3">{r.check_out_date}</td>
                <td className="p-3">{r.total_amount}</td>
                <td className="p-3 text-right space-x-2">
                  {r.status === "booked" && (
                    <Button onClick={() => checkin.mutate(r.id)}>Check in</Button>
                  )}
                  {r.status === "checked_in" && (
                    <Button onClick={() => checkout.mutate(r.id)}>Check out</Button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {(checkin.isError || checkout.isError) && (
        <p className="text-sm text-red-600 mt-3">
          {apiErrorMessage(checkin.error ?? checkout.error)}
        </p>
      )}
    </div>
  );
}