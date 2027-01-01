import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api, apiErrorMessage } from "../../lib/api";
import type { IncomeStatement, TrialBalanceRow } from "../../types/api";
import {
  Badge, Button, Card, CardBody, CardHeader, ErrorText,
  Input, Label, PageHeader, Select,
} from "../../components/ui";

export function AccountingPage({ propertyId }: { propertyId: string }) {
  const qc = useQueryClient();
  const [err, setErr] = useState("");
  const today = new Date().toISOString().slice(0, 10);
  const monthAgo = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);

  const tb = useQuery({
    queryKey: ["trial-balance", propertyId],
    queryFn: async () =>
      (await api.get<TrialBalanceRow[]>("/api/v1/accounting/trial-balance", {
        params: { property_id: propertyId, as_of: today },
      })).data,
  });

  const is = useQuery({
    queryKey: ["income-statement", propertyId, monthAgo, today],
    queryFn: async () =>
      (await api.get<IncomeStatement>("/api/v1/accounting/income-statement", {
        params: { property_id: propertyId, date_from: monthAgo, date_to: today },
      })).data,
  });

  const nightAudit = useMutation({
    mutationFn: async () =>
      (await api.post("/api/v1/accounting/night-audit", null, {
        params: { property_id: propertyId },
      })).data,
    onSuccess: () => { setErr(""); qc.invalidateQueries({ queryKey: ["trial-balance"] }); },
    onError: (e) => setErr(apiErrorMessage(e)),
  });

  return (
    <div>
      <PageHeader title="Accounting" subtitle="General ledger, night audit and statements" />
      {err && <ErrorText>{err}</ErrorText>}

      <Card className="mb-4">
        <CardHeader title="Night audit" action={
          <Button onClick={() => nightAudit.mutate()} disabled={nightAudit.isPending}>
            {nightAudit.isPending ? "Running…" : "Run night audit"}
          </Button>
        } />
        <CardBody>
          <p className="text-sm text-slate-500">
            Closes the current business date, marks no-shows, and moves to the next day.
          </p>
        </CardBody>
      </Card>

      {is.data && (
        <div className="mb-4 grid grid-cols-3 gap-3">
          <Stat label="Revenue (30d)" value={is.data.revenue} tone="success" />
          <Stat label="Expense (30d)" value={is.data.expense} tone="danger" />
          <Stat label="Net income" value={is.data.net_income}
            tone={Number(is.data.net_income) >= 0 ? "success" : "danger"} />
        </div>
      )}

      <h2 className="mb-2 text-lg font-semibold text-slate-900">Trial balance</h2>
      <div className="table-wrapper">
        <table className="table">
          <thead>
            <tr><th>Code</th><th>Account</th><th>Type</th><th className="text-right">Debit</th><th className="text-right">Credit</th><th className="text-right">Balance</th></tr>
          </thead>
          <tbody>
            {tb.data?.length === 0 && (
              <tr><td colSpan={6} className="text-center text-slate-400">No postings yet.</td></tr>
            )}
            {tb.data?.map((r) => (
              <tr key={r.code}>
                <td className="font-mono">{r.code}</td>
                <td>{r.name}</td>
                <td><Badge tone="neutral">{r.type}</Badge></td>
                <td className="text-right tabular-nums">{r.debit}</td>
                <td className="text-right tabular-nums">{r.credit}</td>
                <td className="text-right tabular-nums font-medium">{r.balance}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone: "success" | "danger" }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-3">
      <div className="text-xs uppercase tracking-wide text-slate-500">{label}</div>
      <div className={`text-lg font-semibold ${tone === "danger" ? "text-red-600" : "text-emerald-700"}`}>{value}</div>
    </div>
  );
}