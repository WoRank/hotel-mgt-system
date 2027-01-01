import { Link } from "react-router-dom";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, apiErrorMessage } from "../../lib/api";
import type { Reservation } from "../../types/api";
import { Button } from "../../components/ui";
import { FolioPanel } from "./FolioPanel";

export function ReservationsPage() {
  const qc = useQueryClient();
  const [expandedFolio, setExpandedFolio] = useState<string | null>(null);

  const { data, isError } = useQuery({
    queryKey: ["reservations"],
    queryFn: async () => (await api.get<Reservation[]>("/api/v1/reservations")).data,
    retry: false,
  });

  const confirm = useMutation({
    mutationFn: async (id: string) =>
      (await api.post<Reservation>(`/api/v1/reservations/${id}/confirm`)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["reservations"] }),
  });

  const checkin = useMutation({
    mutationFn: async (id: string) =>
      (await api.post<Reservation>(`/api/v1/reservations/${id}/check-in`)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["reservations"] }),
  });

  const checkout = useMutation({
    mutationFn: async (id: string) =>
      (await api.post<Reservation>(`/api/v1/reservations/${id}/check-out`)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["reservations"] }),
  });

  const cancel = useMutation({
    mutationFn: async (id: string) =>
      (await api.post<Reservation>(`/api/v1/reservations/${id}/cancel`, null, {
        params: { reason: "cancelled from UI" },
      })).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["reservations"] }),
  });

  const noShow = useMutation({
    mutationFn: async (id: string) =>
      (await api.post<Reservation>(`/api/v1/reservations/${id}/no-show`)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["reservations"] }),
  });

  const busy =
    confirm.isPending || checkin.isPending || checkout.isPending ||
    cancel.isPending || noShow.isPending;

  const error =
    confirm.error ?? checkin.error ?? checkout.error ?? cancel.error ?? noShow.error;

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

      {error && (
        <p className="text-sm text-red-600 bg-red-50 border border-red-200 p-3 rounded mb-4">
          {apiErrorMessage(error)}
        </p>
      )}

      {data && data.length === 0 && <p className="text-slate-500">No reservations yet.</p>}

      {data && data.length > 0 && (
        <div className="space-y-2">
          <table className="w-full bg-white rounded shadow text-sm">
            <thead className="bg-slate-100 text-left">
              <tr>
                <th className="p-3">Status</th>
                <th className="p-3">Check-in</th>
                <th className="p-3">Check-out</th>
                <th className="p-3">Total</th>
                <th className="p-3">Actions</th>
              </tr>
            </thead>
            <tbody>
              {data.map((r) => (
                <tr key={r.id} className="border-t">
                  <td className="p-3">
                    <span className={
                      r.status === "checked_out" ? "text-green-700" :
                      r.status === "cancelled" || r.status === "no_show" ? "text-red-600" :
                      r.status === "checked_in" ? "text-blue-700" :
                      r.status === "confirmed" ? "text-slate-700" : "text-slate-500"
                    }>
                      {r.status}
                    </span>
                  </td>
                  <td className="p-3">{r.check_in_date}</td>
                  <td className="p-3">{r.check_out_date}</td>
                  <td className="p-3">{r.total_amount}</td>
                  <td className="p-3">
                    <div className="flex gap-2 flex-wrap">
                      {r.status === "pending" && (
                        <Button onClick={() => confirm.mutate(r.id)} disabled={busy}>
                          {confirm.isPending ? "…" : "Confirm"}
                        </Button>
                      )}
                      {r.status === "confirmed" && (
                        <>
                          <Button onClick={() => checkin.mutate(r.id)} disabled={busy}>
                            {checkin.isPending ? "…" : "Check in"}
                          </Button>
                          <Button onClick={() => noShow.mutate(r.id)} disabled={busy}
                            className="bg-amber-600! hover:bg-amber-500!">
                            {noShow.isPending ? "…" : "No show"}
                          </Button>
                        </>
                      )}
                      {r.status === "checked_in" && (
                        <Button onClick={() => checkout.mutate(r.id)} disabled={busy}>
                          {checkout.isPending ? "…" : "Check out"}
                        </Button>
                      )}
                      {(r.status === "pending" || r.status === "confirmed") && (
                        <Button onClick={() => cancel.mutate(r.id)} disabled={busy}
                          className="bg-red-600! hover:bg-red-500!">
                          {cancel.isPending ? "…" : "Cancel"}
                        </Button>
                      )}
                      {(r.status === "checked_in" || r.status === "checked_out" ||
                        r.status === "confirmed") && (
                        <button
                          onClick={() => setExpandedFolio(expandedFolio === r.id ? null : r.id)}
                          className="text-sm text-slate-600 hover:underline">
                          {expandedFolio === r.id ? "Hide folio" : "Folio"}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {expandedFolio && (
            <div className="mt-4">
              <FolioPanel reservationId={expandedFolio} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}