import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api, apiErrorMessage } from "../../lib/api";
import type { CashierShift, ShiftSummary } from "../../types/api";
import {
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  ErrorText,
  Input,
  Label,
  PageHeader,
} from "../../components/ui";

export function ShiftsPage({ outletId }: { outletId: string }) {
  const qc = useQueryClient();
  const [err, setErr] = useState("");

  const current = useQuery({
    queryKey: ["shift-current", outletId],
    queryFn: async () =>
      (
        await api.get<CashierShift | null>("/api/v1/shifts/current", {
          params: { outlet_id: outletId },
        })
      ).data,
    retry: false,
  });

  const history = useQuery({
    queryKey: ["shifts", outletId],
    queryFn: async () =>
      (
        await api.get<CashierShift[]>("/api/v1/shifts", {
          params: { outlet_id: outletId },
        })
      ).data,
  });

  const [openFloat, setOpenFloat] = useState("0");
  const openShift = useMutation({
    mutationFn: async () =>
      (
        await api.post<CashierShift>("/api/v1/shifts/open", {
          outlet_id: outletId,
          opening_float: openFloat,
        })
      ).data,
    onSuccess: () => {
      setErr("");
      setOpenFloat("0");
      qc.invalidateQueries({ queryKey: ["shift-current", outletId] });
      qc.invalidateQueries({ queryKey: ["shifts", outletId] });
    },
    onError: (e) => setErr(apiErrorMessage(e)),
  });

  return (
    <div>
      <PageHeader
        title="Cashier shifts"
        subtitle="Each cashier opens their own shift with their own float"
      />
      {err && <ErrorText>{err}</ErrorText>}

      {current.data ? (
        <CurrentShiftPanel
          shift={current.data}
          onClosed={() => {
            qc.invalidateQueries({ queryKey: ["shift-current", outletId] });
            qc.invalidateQueries({ queryKey: ["shifts", outletId] });
          }}
        />
      ) : (
        <Card className="mb-6">
          <CardHeader title="You have no open shift" />
          <CardBody>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <div>
                <Label htmlFor="float">Opening float (cash)</Label>
                <Input
                  id="float"
                  type="number"
                  step="0.01"
                  value={openFloat}
                  onChange={(e) => setOpenFloat(e.target.value)}
                  className="w-40"
                />
              </div>
              <Button
                onClick={() => openShift.mutate()}
                disabled={openShift.isPending}
              >
                {openShift.isPending ? "Opening…" : "Open my shift"}
              </Button>
            </div>
            <p className="mt-3 text-xs text-slate-500">
              Other cashiers at this outlet can have their own shifts open at
              the same time — each is reconciled separately.
            </p>
          </CardBody>
        </Card>
      )}

      <h2 className="mb-2 text-lg font-semibold text-slate-900">
        Shift history (all cashiers)
      </h2>
      <div className="table-wrapper">
        <table className="table">
          <thead>
            <tr>
              <th>Opened</th>
              <th>Cashier</th>
              <th className="hide-sm">Closed</th>
              <th className="hide-sm">Opening float</th>
              <th className="hide-sm">Closing count</th>
              <th>Over/short</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {history.data?.length === 0 && (
              <tr>
                <td colSpan={7} className="text-center text-slate-400">
                  No shifts yet.
                </td>
              </tr>
            )}
            {history.data?.map((s) => (
              <tr key={s.id}>
                <td className="text-xs">
                  {new Date(s.opened_at).toLocaleString()}
                </td>
                <td className="font-mono text-xs">
                  {s.cashier_id.slice(0, 8)}
                </td>
                <td className="hide-sm text-xs">
                  {s.closed_at ? new Date(s.closed_at).toLocaleString() : "—"}
                </td>
                <td className="hide-sm">{s.opening_float}</td>
                <td className="hide-sm">{s.closing_count ?? "—"}</td>
                <td>
                  {s.over_short != null ? (
                    <Badge
                      tone={
                        Number(s.over_short) < 0
                          ? "danger"
                          : Number(s.over_short) > 0
                          ? "warning"
                          : "success"
                      }
                    >
                      {s.over_short}
                    </Badge>
                  ) : (
                    "—"
                  )}
                </td>
                <td>
                  <Badge tone={s.closed_at ? "neutral" : "info"}>
                    {s.closed_at ? "closed" : "open"}
                  </Badge>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function CurrentShiftPanel({
  shift,
  onClosed,
}: {
  shift: CashierShift;
  onClosed: () => void;
}) {
  const [count, setCount] = useState("");
  const [notes, setNotes] = useState("");
  const [err, setErr] = useState("");

  const summary = useQuery({
    queryKey: ["shift-summary", shift.id],
    queryFn: async () =>
      (await api.get<ShiftSummary>(`/api/v1/shifts/${shift.id}/summary`)).data,
  });

  const closeShift = useMutation({
    mutationFn: async () =>
      (
        await api.post<CashierShift>(`/api/v1/shifts/${shift.id}/close`, {
          closing_count: count,
          notes: notes || null,
        })
      ).data,
    onSuccess: () => {
      setErr("");
      onClosed();
    },
    onError: (e) => setErr(apiErrorMessage(e)),
  });

  return (
    <Card className="mb-6">
      <CardHeader
        title="Your open shift"
        action={<Badge tone="info">open</Badge>}
      />
      <CardBody>
        {err && <ErrorText>{err}</ErrorText>}

        <div className="mb-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Stat
            label="Opened at"
            value={new Date(shift.opened_at).toLocaleString()}
          />
          <Stat label="Opening float" value={shift.opening_float} />
          <Stat
            label="Expected cash"
            value={summary.data?.expected_cash ?? "…"}
            highlight
          />
        </div>

        <div className="mb-5 grid grid-cols-1 gap-4 lg:grid-cols-2">
          <BreakdownTable
            title="Your POS payments"
            rows={summary.data?.pos_payments ?? []}
          />
          <BreakdownTable
            title="Your folio payments"
            rows={summary.data?.folio_payments ?? []}
          />
        </div>

        <div className="rounded-lg border border-slate-200 p-4">
          <div className="mb-2 text-sm font-medium text-slate-700">
            Close shift — cash count
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <div>
              <Label htmlFor="count">Counted cash</Label>
              <Input
                id="count"
                type="number"
                step="0.01"
                value={count}
                onChange={(e) => setCount(e.target.value)}
                className="w-40"
              />
            </div>
            <div className="flex-1">
              <Label htmlFor="notes">Notes (optional)</Label>
              <Input
                id="notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
            <Button
              variant="danger"
              onClick={() => closeShift.mutate()}
              disabled={!count || closeShift.isPending}
            >
              {closeShift.isPending ? "Closing…" : "Close shift"}
            </Button>
          </div>
        </div>
      </CardBody>
    </Card>
  );
}

function Stat({
  label,
  value,
  highlight,
}: {
  label: string;
  value: string;
  highlight?: boolean;
}) {
  return (
    <div>
      <div className="text-xs uppercase tracking-wide text-slate-500">
        {label}
      </div>
      <div
        className={`text-lg font-semibold ${
          highlight ? "text-brand-700" : "text-slate-900"
        }`}
      >
        {value}
      </div>
    </div>
  );
}

function BreakdownTable({
  title,
  rows,
}: {
  title: string;
  rows: { method: string; count: number; total: string }[];
}) {
  return (
    <div className="rounded-lg border border-slate-200 p-4">
      <div className="mb-2 text-sm font-medium text-slate-700">{title}</div>
      {rows.length === 0 ? (
        <p className="text-sm text-slate-400">No payments in this shift.</p>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="text-xs uppercase text-slate-500">
              <th className="pb-1 text-left">Method</th>
              <th className="pb-1 text-right">Count</th>
              <th className="pb-1 text-right">Total</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className="border-t border-slate-100">
                <td className="py-1 capitalize">
                  {r.method.replace(/_/g, " ")}
                </td>
                <td className="py-1 text-right">{r.count}</td>
                <td className="py-1 text-right font-medium tabular-nums">
                  {r.total}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}