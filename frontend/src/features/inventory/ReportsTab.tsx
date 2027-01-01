import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "../../lib/api";
import type { LowStockRow, ValuationReport } from "../../types/api";

type Tab = "valuation" | "low" | "consumption" | "slow" | "variance" | "ledger";
type SlowMovingReport = {
  rows: Array<{
    stock_item_id: string;
    stock_item_name: string;
    unit: string;
    quantity: string;
    unit_cost: string;
    value: string;
  }>;
};
type ConsumptionReport = {
  rows: Array<{
    stock_item_id: string;
    stock_item_name: string;
    unit: string;
    consumed: string;
    unit_cost: string;
    consumed_value: string;
  }>;
  total_value: string;
};
type VarianceReport = {
  rows: Array<{
    count_id: string;
    counted_at: string;
    stock_item_name: string;
    system_quantity: string;
    counted_quantity: string;
    variance: string;
    variance_value: string;
  }>;
  total_variance_value: string;
};
type MovementLedgerReport = {
  rows: Array<{
    id: string;
    created_at: string;
    movement_type: string;
    quantity: string;
    unit_cost: string | null;
    reference_type: string | null;
    reference_id: string | null;
    reason: string | null;
  }>;
};

export function ReportsTab({ storeId }: { storeId: string }) {
  const [tab, setTab] = useState<Tab>("valuation");

  const labels: Record<Tab, string> = {
    valuation: "Valuation",
    low: "Low stock",
    consumption: "Consumption",
    slow: "Slow-moving",
    variance: "Variance",
    ledger: "Ledger",
  };

  return (
    <div className="bg-white rounded shadow p-4">
      <div className="flex gap-2 border-b mb-4 pb-2 text-sm flex-wrap">
        {(Object.keys(labels) as Tab[]).map((t) => (
          <button key={t} onClick={() => setTab(t)}
            className={`px-3 py-1 rounded ${tab === t ? "bg-slate-900 text-white" : "hover:bg-slate-100"}`}>
            {labels[t]}
          </button>
        ))}
      </div>
      {tab === "valuation" && <ValuationTab storeId={storeId} />}
      {tab === "low" && <LowStockTab storeId={storeId} />}
      {tab === "consumption" && <ConsumptionTab storeId={storeId} />}
      {tab === "slow" && <SlowMovingTab storeId={storeId} />}
      {tab === "variance" && <VarianceTab storeId={storeId} />}
      {tab === "ledger" && <LedgerTab storeId={storeId} />}
    </div>
  );
}

function ValuationTab({ storeId }: { storeId: string }) {
  const q = useQuery({
    queryKey: ["report-valuation", storeId],
    queryFn: async () =>
      (await api.get<ValuationReport>("/api/v1/inventory/valuation", {
        params: { store_id: storeId },
      })).data,
  });
  if (q.isLoading) return <p className="text-sm text-slate-500">Loading…</p>;
  if (q.error) return <p className="text-sm text-red-600">Failed to load valuation.</p>;
  const rows = q.data?.rows ?? [];
  return (
    <div>
      {rows.length === 0 ? (
        <p className="text-sm text-slate-500">No stock balances to value.</p>
      ) : (
        <table className="w-full text-sm">
          <thead className="bg-slate-100 text-left">
            <tr>
              <th className="p-2">Item</th><th className="p-2">Qty</th>
              <th className="p-2">Unit cost</th><th className="p-2">Value</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.stock_item_id} className="border-t">
                <td className="p-2">{r.stock_item_name} ({r.unit})</td>
                <td className="p-2">{r.quantity}</td>
                <td className="p-2">{r.unit_cost}</td>
                <td className="p-2">{r.total_value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="mt-2 text-sm font-medium">Total value: {q.data?.total_value ?? "0"}</p>
      <p className="mt-1 text-xs text-slate-400">
        Unit cost is the most recent receipt cost for each item.
      </p>
    </div>
  );
}

function LowStockTab({ storeId }: { storeId: string }) {
  const q = useQuery({
    queryKey: ["report-low-stock", storeId],
    queryFn: async () =>
      (await api.get<LowStockRow[]>("/api/v1/inventory/low-stock", {
        params: { store_id: storeId },
      })).data,
  });
  if (q.isLoading) return <p className="text-sm text-slate-500">Loading…</p>;
  if (q.error) return <p className="text-sm text-red-600">Failed to load low stock.</p>;
  if (!q.data?.length) return <p className="text-sm text-slate-500">No items below reorder level.</p>;
  return (
    <table className="w-full text-sm">
      <thead className="bg-slate-100 text-left">
        <tr>
          <th className="p-2">Item</th><th className="p-2">Balance</th>
          <th className="p-2">Reorder level</th><th className="p-2">Shortage</th>
        </tr>
      </thead>
      <tbody>
        {q.data.map((r) => (
          <tr key={r.stock_item_id} className="border-t">
            <td className="p-2">{r.stock_item_name} ({r.unit})</td>
            <td className="p-2">{r.balance}</td>
            <td className="p-2">{r.reorder_level}</td>
            <td className="p-2 text-red-600 font-medium">{r.shortage}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function ConsumptionTab({ storeId }: { storeId: string }) {
  const [days, setDays] = useState(30);
  const q = useQuery({
    queryKey: ["report-consumption", storeId, days],
    queryFn: async () =>
      (await api.get<ConsumptionReport>("/api/v1/inventory/reports/consumption", {
        params: { store_id: storeId, days },
      })).data,
  });
  if (q.isLoading) return <p className="text-sm text-slate-500">Loading…</p>;
  if (q.error) return <p className="text-sm text-red-600">Failed to load consumption.</p>;
  const rows = q.data?.rows ?? [];
  return (
    <div>
      <div className="mb-3 flex items-center gap-2 text-sm">
        <label>Period:</label>
        <select value={days} onChange={(e) => setDays(Number(e.target.value))}
          className="border rounded px-2 py-1">
          <option value={7}>Last 7 days</option>
          <option value={30}>Last 30 days</option>
          <option value={90}>Last 90 days</option>
          <option value={180}>Last 180 days</option>
        </select>
      </div>
      {rows.length === 0 ? (
        <p className="text-sm text-slate-500">No consumption in this period.</p>
      ) : (
        <table className="w-full text-sm">
          <thead className="bg-slate-100 text-left">
            <tr>
              <th className="p-2">Item</th><th className="p-2">Consumed</th>
              <th className="p-2">Unit cost</th><th className="p-2">Value</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r: ConsumptionReport["rows"][number]) => (
              <tr key={r.stock_item_id} className="border-t">
                <td className="p-2">{r.stock_item_name} ({r.unit})</td>
                <td className="p-2">{r.consumed}</td>
                <td className="p-2">{r.unit_cost}</td>
                <td className="p-2">{r.consumed_value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="mt-2 text-sm font-medium">Total consumed value: {q.data?.total_value ?? "0"}</p>
    </div>
  );
}

function SlowMovingTab({ storeId }: { storeId: string }) {
  const [days, setDays] = useState(90);
  const q = useQuery({
    queryKey: ["report-slow", storeId, days],
    queryFn: async () =>
      (await api.get<SlowMovingReport>("/api/v1/inventory/reports/slow-moving", {
        params: { store_id: storeId, days },
      })).data,
  });
  if (q.isLoading) return <p className="text-sm text-slate-500">Loading…</p>;
  if (q.error) return <p className="text-sm text-red-600">Failed to load slow-moving report.</p>;
  const rows = q.data?.rows ?? [];
  return (
    <div>
      <div className="mb-3 flex items-center gap-2 text-sm">
        <label>No outflow in last:</label>
        <select value={days} onChange={(e) => setDays(Number(e.target.value))}
          className="border rounded px-2 py-1">
          <option value={30}>30 days</option>
          <option value={60}>60 days</option>
          <option value={90}>90 days</option>
          <option value={180}>180 days</option>
        </select>
      </div>
      {rows.length === 0 ? (
        <p className="text-sm text-slate-500">No slow-moving items.</p>
      ) : (
        <table className="w-full text-sm">
          <thead className="bg-slate-100 text-left">
            <tr>
              <th className="p-2">Item</th><th className="p-2">Qty on hand</th>
              <th className="p-2">Unit cost</th><th className="p-2">Value</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r: SlowMovingReport["rows"][number]) => (
              <tr key={r.stock_item_id} className="border-t">
                <td className="p-2">{r.stock_item_name} ({r.unit})</td>
                <td className="p-2">{r.quantity}</td>
                <td className="p-2">{r.unit_cost}</td>
                <td className="p-2">{r.value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

function VarianceTab({ storeId }: { storeId: string }) {
  const q = useQuery({
    queryKey: ["report-variance", storeId],
    queryFn: async () =>
      (await api.get<VarianceReport>("/api/v1/inventory/reports/variance", {
        params: { store_id: storeId },
      })).data,
  });
  if (q.isLoading) return <p className="text-sm text-slate-500">Loading…</p>;
  if (q.error) return <p className="text-sm text-red-600">Failed to load variance report.</p>;
  const rows = q.data?.rows ?? [];
  if (rows.length === 0) return <p className="text-sm text-slate-500">No stocktake variances recorded.</p>;
  return (
    <div>
      <table className="w-full text-sm">
        <thead className="bg-slate-100 text-left">
          <tr>
            <th className="p-2">Count date</th>
            <th className="p-2">Item</th>
            <th className="p-2">System</th>
            <th className="p-2">Counted</th>
            <th className="p-2">Variance</th>
            <th className="p-2">Variance value</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r: VarianceReport["rows"][number], i: number) => (
            <tr key={`${r.count_id}-${i}`} className="border-t">
              <td className="p-2 text-xs">{new Date(r.counted_at).toLocaleDateString()}</td>
              <td className="p-2">{r.stock_item_name}</td>
              <td className="p-2">{r.system_quantity}</td>
              <td className="p-2">{r.counted_quantity}</td>
              <td className={`p-2 font-medium ${Number(r.variance) < 0 ? "text-red-600" : "text-green-700"}`}>
                {r.variance}
              </td>
              <td className="p-2">{r.variance_value}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-sm font-medium">
        Total variance value: {q.data?.total_variance_value ?? "0"}
      </p>
    </div>
  );
}

function LedgerTab({ storeId }: { storeId: string }) {
  const today = new Date().toISOString().slice(0, 10);
  const monthAgo = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
  const [from, setFrom] = useState(monthAgo);
  const [to, setTo] = useState(today);

  const q = useQuery({
    queryKey: ["report-ledger", storeId, from, to],
    queryFn: async () =>
      (await api.get<MovementLedgerReport>("/api/v1/inventory/reports/ledger", {
        params: {
          store_id: storeId,
          date_from: `${from}T00:00:00Z`,
          date_to: `${to}T23:59:59Z`,
        },
      })).data,
  });
  if (q.isLoading) return <p className="text-sm text-slate-500">Loading…</p>;
  if (q.error) return <p className="text-sm text-red-600">Failed to load ledger.</p>;
  const rows = q.data?.rows ?? [];
  return (
    <div>
      <div className="mb-3 flex gap-3 items-center text-sm">
        <label>From:</label>
        <input type="date" value={from} onChange={(e) => setFrom(e.target.value)}
          className="border rounded px-2 py-1" />
        <label>To:</label>
        <input type="date" value={to} onChange={(e) => setTo(e.target.value)}
          className="border rounded px-2 py-1" />
      </div>
      {rows.length === 0 ? (
        <p className="text-sm text-slate-500">No movements in this period.</p>
      ) : (
        <table className="w-full text-sm">
          <thead className="bg-slate-100 text-left">
            <tr>
              <th className="p-2">When</th><th className="p-2">Type</th>
              <th className="p-2">Qty</th><th className="p-2">Unit cost</th>
              <th className="p-2">Reference</th><th className="p-2">Reason</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r: MovementLedgerReport["rows"][number]) => (
              <tr key={r.id} className="border-t">
                <td className="p-2 text-xs">{new Date(r.created_at).toLocaleString()}</td>
                <td className="p-2">{r.movement_type}</td>
                <td className={`p-2 ${Number(r.quantity) < 0 ? "text-red-600" : "text-green-700"}`}>
                  {r.quantity}
                </td>
                <td className="p-2">{r.unit_cost ?? "—"}</td>
                <td className="p-2 text-xs">
                  {r.reference_type ? `${r.reference_type}:${r.reference_id?.slice(0, 8)}` : "—"}
                </td>
                <td className="p-2">{r.reason ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}