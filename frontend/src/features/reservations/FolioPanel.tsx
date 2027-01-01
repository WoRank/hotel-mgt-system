import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api, apiErrorMessage } from "../../lib/api";
import type { Folio } from "../../types/api";
import { Button } from "../../components/ui";

export function FolioPanel({ reservationId }: { reservationId: string }) {
  const qc = useQueryClient();
  const [err, setErr] = useState("");
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("cash");
  const [reference, setReference] = useState("");

  const { data: folio, isLoading, isError } = useQuery({
    queryKey: ["folio", reservationId],
    queryFn: async () =>
      (await api.get<Folio>(`/api/v1/reservations/${reservationId}/folio`)).data,
    retry: false,
  });

  const postPayment = useMutation({
    mutationFn: async () =>
      (await api.post<Folio>(
        `/api/v1/reservations/${reservationId}/folio/payments`,
        {
          amount,
          method,
          reference: reference || null,
        }
      )).data,
    onSuccess: () => {
      setAmount("");
      setReference("");
      setErr("");
      qc.invalidateQueries({ queryKey: ["folio", reservationId] });
      qc.invalidateQueries({ queryKey: ["reservations"] });
    },
    onError: (e) => setErr(apiErrorMessage(e)),
  });

  if (isLoading) {
    return <p className="text-sm text-slate-500">Loading folio…</p>;
  }
  if (isError) {
    return (
      <p className="text-sm text-red-600">
        Failed to load folio. The folio endpoint may not be available.
      </p>
    );
  }
  if (!folio) {
    return (
      <p className="text-sm text-slate-500">
        No folio opened for this reservation.
      </p>
    );
  }

  const needsReference = method === "mobile_money" || method === "card";

  return (
    <div className="bg-white rounded shadow p-4">
      <h3 className="font-medium mb-2">Guest folio</h3>

      {err && (
        <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded p-2 mb-2">
          {err}
        </p>
      )}

      <table className="w-full text-sm mb-4">
        <thead className="bg-slate-100 text-left">
          <tr>
            <th className="p-2">Date</th>
            <th className="p-2">Description</th>
            <th className="p-2">Reference</th>
            <th className="p-2 text-right">Amount</th>
          </tr>
        </thead>
        <tbody>
          {folio.entries.length === 0 && (
            <tr>
              <td className="p-2 text-slate-500" colSpan={4}>
                No entries yet.
              </td>
            </tr>
          )}
          {folio.entries.map((e) => (
            <tr key={e.id} className="border-t">
              <td className="p-2 text-xs text-slate-500">
                {new Date(e.posted_at).toLocaleString()}
              </td>
              <td className="p-2">{e.description}</td>
              <td className="p-2 text-xs font-mono">
                {e.reference ?? "—"}
              </td>
              <td
                className={`p-2 text-right ${
                  e.entry_type === "payment" ? "text-green-700" : ""
                }`}
              >
                {e.amount}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <p className="font-medium mb-2">
        Balance:{" "}
        <span className={Number(folio.balance) === 0 ? "text-green-700" : ""}>
          {folio.balance}
        </span>
      </p>

      {folio.status === "open" && Number(folio.balance) > 0 && (
        <div className="flex gap-2 items-center flex-wrap">
          <input
            type="number"
            step="0.01"
            min="0"
            placeholder="Amount"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="border rounded px-2 py-1 text-sm w-32"
          />
          <select
            value={method}
            onChange={(e) => setMethod(e.target.value)}
            className="border rounded px-2 py-1 text-sm"
          >
            <option value="cash">Cash</option>
            <option value="card">Card</option>
            <option value="mobile_money">Mobile Money</option>
          </select>

          {needsReference && (
            <input
              placeholder={
                method === "card"
                  ? "Auth / last 4 digits"
                  : "Mobile Money transaction code"
              }
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              className="border rounded px-2 py-1 text-sm w-56"
            />
          )}

          <Button
            onClick={() => postPayment.mutate()}
            disabled={
              !amount ||
              Number(amount) <= 0 ||
              postPayment.isPending ||
              (needsReference && !reference)
            }
          >
            {postPayment.isPending ? "Posting…" : "Post payment"}
          </Button>
        </div>
      )}

      {folio.status === "open" && Number(folio.balance) === 0 && (
        <p className="text-sm text-slate-500">Balance is settled. No payment needed.</p>
      )}

      {folio.status !== "open" && (
        <p className="text-sm text-slate-500">Folio is closed.</p>
      )}
    </div>
  );
}