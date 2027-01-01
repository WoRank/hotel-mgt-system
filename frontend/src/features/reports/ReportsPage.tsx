import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "../../lib/api";
import type {
  AdrReport,
  BalanceSheetReport,
  DailyRevenueReport,
  DepartmentalPLReport,
  FinancialRatiosReport,
  IncomeStatementReport,
  InventoryValuationReport,
  OccupancyReport,
  OutletSalesReport,
  RevParReport,
  TrialBalanceRow,
} from "../../types/api";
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

type Tab =
  | "overview"
  | "outlets"
  | "daily"
  | "inventory"
  | "trial-balance"
  | "income-statement"
  | "balance-sheet"
  | "departmental-pl"
  | "financial-ratios";

export function ReportsPage({
  propertyId,
  outletId,
  storeId,
}: {
  propertyId: string;
  outletId: string;
  storeId: string;
}) {
  const [tab, setTab] = useState<Tab>("overview");
  const [dateFrom, setDateFrom] = useState(() =>
    new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10)
  );
  const [dateTo, setDateTo] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );

  const operationalTabs: { id: Tab; label: string }[] = [
    { id: "overview", label: "Overview" },
    { id: "outlets", label: "Outlet sales" },
    { id: "daily", label: "Daily revenue" },
    { id: "inventory", label: "Inventory value" },
  ];

  const financialTabs: { id: Tab; label: string }[] = [
    { id: "trial-balance", label: "Trial balance" },
    { id: "income-statement", label: "Income statement" },
    { id: "balance-sheet", label: "Balance sheet" },
    { id: "departmental-pl", label: "Departmental P&L" },
    { id: "financial-ratios", label: "Financial ratios" },
  ];

  return (
    <div>
      <PageHeader
        title="Reports"
        subtitle="Operational KPIs and financial statements"
      />

      {/* Date range — applies to range-based reports */}
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <div>
          <Label>From</Label>
          <Input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
          />
        </div>
        <div>
          <Label>To</Label>
          <Input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
          />
        </div>
      </div>

      {/* Operational reports */}
      <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
        Operational
      </div>
      <div className="mb-4 flex flex-wrap gap-2">
        {operationalTabs.map((t) => (
          <Button
            key={t.id}
            variant={tab === t.id ? "primary" : "secondary"}
            size="sm"
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </Button>
        ))}
      </div>

      {/* Financial reports */}
      <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
        Financial
      </div>
      <div className="mb-6 flex flex-wrap gap-2">
        {financialTabs.map((t) => (
          <Button
            key={t.id}
            variant={tab === t.id ? "primary" : "secondary"}
            size="sm"
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </Button>
        ))}
      </div>

      {/* Panels */}
      {tab === "overview" && (
        <OverviewTab propertyId={propertyId} dateFrom={dateFrom} dateTo={dateTo} />
      )}
      {tab === "outlets" && (
        <OutletSalesTab outletId={outletId} dateFrom={dateFrom} dateTo={dateTo} />
      )}
      {tab === "daily" && <DailyRevenueTab propertyId={propertyId} />}
      {tab === "inventory" && <InventoryTab storeId={storeId} />}
      {tab === "trial-balance" && (
        <TrialBalanceTab propertyId={propertyId} asOf={dateTo} />
      )}
      {tab === "income-statement" && (
        <IncomeStatementTab
          propertyId={propertyId}
          dateFrom={dateFrom}
          dateTo={dateTo}
        />
      )}
      {tab === "balance-sheet" && (
        <BalanceSheetTab propertyId={propertyId} asOf={dateTo} />
      )}
      {tab === "departmental-pl" && (
        <DepartmentalPLTab
          propertyId={propertyId}
          dateFrom={dateFrom}
          dateTo={dateTo}
        />
      )}
      {tab === "financial-ratios" && (
        <FinancialRatiosTab
          propertyId={propertyId}
          dateFrom={dateFrom}
          dateTo={dateTo}
        />
      )}
    </div>
  );
}

/* ---------------- Operational reports ---------------- */

function OverviewTab({
  propertyId,
  dateFrom,
  dateTo,
}: {
  propertyId: string;
  dateFrom: string;
  dateTo: string;
}) {
  const occ = useQuery({
    queryKey: ["report-occupancy", propertyId, dateFrom, dateTo],
    queryFn: async () =>
      (
        await api.get<OccupancyReport>("/api/v1/reports/occupancy", {
          params: { property_id: propertyId, date_from: dateFrom, date_to: dateTo },
        })
      ).data,
  });

  const adr = useQuery({
    queryKey: ["report-adr", propertyId, dateFrom, dateTo],
    queryFn: async () =>
      (
        await api.get<AdrReport>("/api/v1/reports/adr", {
          params: { property_id: propertyId, date_from: dateFrom, date_to: dateTo },
        })
      ).data,
  });

  const revpar = useQuery({
    queryKey: ["report-revpar", propertyId, dateFrom, dateTo],
    queryFn: async () =>
      (
        await api.get<RevParReport>("/api/v1/reports/revpar", {
          params: { property_id: propertyId, date_from: dateFrom, date_to: dateTo },
        })
      ).data,
  });

  const err = occ.error ?? adr.error ?? revpar.error;

  return (
    <>
      {err && <ErrorText>{String(err)}</ErrorText>}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KpiCard
          label="Occupancy"
          value={occ.data ? `${occ.data.occupancy_pct}%` : "…"}
          sub={
            occ.data
              ? `${occ.data.room_nights_sold} / ${occ.data.room_nights_available} room-nights`
              : ""
          }
        />
        <KpiCard
          label="ADR"
          value={adr.data?.adr ?? "…"}
          sub={adr.data ? `${adr.data.room_nights_sold} room-nights sold` : ""}
        />
        <KpiCard
          label="RevPAR"
          value={revpar.data?.revpar ?? "…"}
          sub={
            revpar.data
              ? `Revenue ${revpar.data.room_revenue} / ${revpar.data.room_nights_available} available`
              : ""
          }
        />
      </div>
    </>
  );
}

function OutletSalesTab({
  outletId,
  dateFrom,
  dateTo,
}: {
  outletId: string;
  dateFrom: string;
  dateTo: string;
}) {
  const q = useQuery({
    queryKey: ["report-outlet-sales", outletId, dateFrom, dateTo],
    queryFn: async () =>
      (
        await api.get<OutletSalesReport>("/api/v1/reports/outlet-sales", {
          params: { outlet_id: outletId, date_from: dateFrom, date_to: dateTo },
        })
      ).data,
  });

  if (q.isLoading) return <p className="text-sm text-slate-400">Loading…</p>;
  if (q.error) return <ErrorText>{String(q.error)}</ErrorText>;
  if (!q.data) return null;

  return (
    <Card>
      <CardHeader title={`Outlet sales — ${q.data.outlet_name}`} />
      <CardBody>
        <div className="grid grid-cols-3 gap-4">
          <KpiCard label="Orders" value={String(q.data.order_count)} />
          <KpiCard label="Total sales" value={q.data.total_sales} />
          <KpiCard label="Average spend" value={q.data.average_spend} />
        </div>
      </CardBody>
    </Card>
  );
}

function DailyRevenueTab({ propertyId }: { propertyId: string }) {
  const [date, setDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const q = useQuery({
    queryKey: ["report-daily-revenue", propertyId, date],
    queryFn: async () =>
      (
        await api.get<DailyRevenueReport>("/api/v1/reports/daily-revenue", {
          params: { property_id: propertyId, target_date: date },
        })
      ).data,
  });

  return (
    <Card>
      <CardHeader title="Daily revenue" />
      <CardBody>
        <div className="mb-4 max-w-xs">
          <Label>Date</Label>
          <Input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </div>
        {q.isLoading && <p className="text-sm text-slate-400">Loading…</p>}
        {q.error && <ErrorText>{String(q.error)}</ErrorText>}
        {q.data && (
          <div className="grid grid-cols-3 gap-4">
            <KpiCard label="Room revenue" value={q.data.room_revenue} />
            <KpiCard label="POS revenue" value={q.data.pos_revenue} />
            <KpiCard label="Total revenue" value={q.data.total_revenue} />
          </div>
        )}
      </CardBody>
    </Card>
  );
}

function InventoryTab({ storeId }: { storeId: string }) {
  const q = useQuery({
    queryKey: ["report-inventory-valuation", storeId],
    queryFn: async () =>
      (
        await api.get<InventoryValuationReport>(
          "/api/v1/reports/inventory-valuation",
          { params: { store_id: storeId } }
        )
      ).data,
  });

  if (q.isLoading) return <p className="text-sm text-slate-400">Loading…</p>;
  if (q.error) return <ErrorText>{String(q.error)}</ErrorText>;
  if (!q.data) return null;

  return (
    <div>
      <p className="mb-3 text-sm">
        <Badge tone="info">Total value: {q.data.total_value}</Badge>
      </p>
      <div className="table-wrapper">
        <table className="table">
          <thead>
            <tr>
              <th>Item</th>
              <th>Unit</th>
              <th className="text-right">Qty</th>
              <th className="text-right">Unit cost</th>
              <th className="text-right">Total value</th>
            </tr>
          </thead>
          <tbody>
            {q.data.rows.length === 0 && (
              <tr>
                <td colSpan={5} className="text-center text-slate-400">
                  No stock balances.
                </td>
              </tr>
            )}
            {q.data.rows.map((r) => (
              <tr key={r.stock_item_id}>
                <td className="font-medium text-slate-900">{r.stock_item_name}</td>
                <td>{r.unit}</td>
                <td className="text-right tabular-nums">{r.quantity}</td>
                <td className="text-right tabular-nums">{r.unit_cost}</td>
                <td className="text-right tabular-nums font-medium">
                  {r.total_value}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ---------------- Financial reports ---------------- */

function TrialBalanceTab({
  propertyId,
  asOf,
}: {
  propertyId: string;
  asOf: string;
}) {
  const q = useQuery({
    queryKey: ["report-trial-balance", propertyId, asOf],
    queryFn: async () =>
      (
        await api.get<TrialBalanceRow[]>("/api/v1/reports/trial-balance", {
          params: { property_id: propertyId, as_of: asOf },
        })
      ).data,
  });

  if (q.isLoading) return <p className="text-sm text-slate-400">Loading…</p>;
  if (q.error) return <ErrorText>{String(q.error)}</ErrorText>;

  const totalDr = (q.data ?? []).reduce((s, r) => s + Number(r.debit), 0);
  const totalCr = (q.data ?? []).reduce((s, r) => s + Number(r.credit), 0);
  const balanced = Math.abs(totalDr - totalCr) < 0.01;

  return (
    <div className="table-wrapper">
      <table className="table">
        <thead>
          <tr>
            <th>Code</th>
            <th>Account</th>
            <th>Type</th>
            <th>Department</th>
            <th className="text-right">Debit</th>
            <th className="text-right">Credit</th>
            <th className="text-right">Balance</th>
          </tr>
        </thead>
        <tbody>
          {q.data?.length === 0 && (
            <tr>
              <td colSpan={7} className="text-center text-slate-400">
                No journal postings yet.
              </td>
            </tr>
          )}
          {q.data?.map((r) => (
            <tr key={r.code}>
              <td className="font-mono">{r.code}</td>
              <td>{r.name}</td>
              <td>
                <Badge tone="neutral">{r.type}</Badge>
              </td>
              <td>{r.department ?? "—"}</td>
              <td className="text-right tabular-nums">{r.debit}</td>
              <td className="text-right tabular-nums">{r.credit}</td>
              <td className="text-right tabular-nums font-medium">{r.balance}</td>
            </tr>
          ))}
          <tr className="border-t-2 border-slate-300 font-semibold">
            <td colSpan={4}>Totals</td>
            <td className="text-right tabular-nums">{totalDr.toFixed(2)}</td>
            <td className="text-right tabular-nums">{totalCr.toFixed(2)}</td>
            <td className="text-right">
              {balanced ? (
                <Badge tone="success">balanced</Badge>
              ) : (
                <Badge tone="danger">out of balance</Badge>
              )}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

function IncomeStatementTab({
  propertyId,
  dateFrom,
  dateTo,
}: {
  propertyId: string;
  dateFrom: string;
  dateTo: string;
}) {
  const q = useQuery({
    queryKey: ["report-income-statement", propertyId, dateFrom, dateTo],
    queryFn: async () =>
      (
        await api.get<IncomeStatementReport>("/api/v1/reports/income-statement", {
          params: { property_id: propertyId, date_from: dateFrom, date_to: dateTo },
        })
      ).data,
  });

  if (q.isLoading) return <p className="text-sm text-slate-400">Loading…</p>;
  if (q.error) return <ErrorText>{String(q.error)}</ErrorText>;
  if (!q.data) return null;

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader title="Revenue" />
        <CardBody>
          <table className="w-full text-sm">
            <tbody>
              {q.data.revenue_lines.length === 0 && (
                <tr>
                  <td className="py-1 text-slate-400">No revenue postings.</td>
                </tr>
              )}
              {q.data.revenue_lines.map((l) => (
                <tr key={l.code} className="border-b border-slate-100">
                  <td className="py-1 font-mono text-xs">{l.code}</td>
                  <td className="py-1">{l.name}</td>
                  <td className="py-1 text-xs text-slate-400">
                    {l.department ?? ""}
                  </td>
                  <td className="py-1 text-right tabular-nums">{l.amount}</td>
                </tr>
              ))}
              <tr className="font-semibold">
                <td colSpan={3} className="py-2">
                  Total revenue
                </td>
                <td className="py-2 text-right tabular-nums">
                  {q.data.total_revenue}
                </td>
              </tr>
            </tbody>
          </table>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Expense" />
        <CardBody>
          <table className="w-full text-sm">
            <tbody>
              {q.data.expense_lines.length === 0 && (
                <tr>
                  <td className="py-1 text-slate-400">No expense postings.</td>
                </tr>
              )}
              {q.data.expense_lines.map((l) => (
                <tr key={l.code} className="border-b border-slate-100">
                  <td className="py-1 font-mono text-xs">{l.code}</td>
                  <td className="py-1">{l.name}</td>
                  <td className="py-1 text-xs text-slate-400">
                    {l.department ?? ""}
                  </td>
                  <td className="py-1 text-right tabular-nums">{l.amount}</td>
                </tr>
              ))}
              <tr className="font-semibold">
                <td colSpan={3} className="py-2">
                  Total expense
                </td>
                <td className="py-2 text-right tabular-nums">
                  {q.data.total_expense}
                </td>
              </tr>
            </tbody>
          </table>
        </CardBody>
      </Card>

      <Card>
        <CardBody>
          <div className="flex items-center justify-between">
            <span className="text-lg font-semibold">Net income</span>
            <span
              className={`text-2xl font-semibold tabular-nums ${
                Number(q.data.net_income) >= 0
                  ? "text-emerald-700"
                  : "text-red-600"
              }`}
            >
              {q.data.net_income}
            </span>
          </div>
        </CardBody>
      </Card>
    </div>
  );
}

function BalanceSheetTab({
  propertyId,
  asOf,
}: {
  propertyId: string;
  asOf: string;
}) {
  const q = useQuery({
    queryKey: ["report-balance-sheet", propertyId, asOf],
    queryFn: async () =>
      (
        await api.get<BalanceSheetReport>("/api/v1/reports/balance-sheet", {
          params: { property_id: propertyId, as_of: asOf },
        })
      ).data,
  });

  if (q.isLoading) return <p className="text-sm text-slate-400">Loading…</p>;
  if (q.error) return <ErrorText>{String(q.error)}</ErrorText>;
  if (!q.data) return null;

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader
          title="Assets"
          action={
            <Badge tone={q.data.balanced ? "success" : "danger"}>
              {q.data.balanced ? "balanced" : "out of balance"}
            </Badge>
          }
        />
        <CardBody>
          <table className="w-full text-sm">
            <tbody>
              {q.data.assets.map((l) => (
                <tr key={l.code} className="border-b border-slate-100">
                  <td className="py-1 font-mono text-xs">{l.code}</td>
                  <td className="py-1">{l.name}</td>
                  <td className="py-1 text-right tabular-nums">{l.amount}</td>
                </tr>
              ))}
              <tr className="font-semibold">
                <td colSpan={2} className="py-2">
                  Total assets
                </td>
                <td className="py-2 text-right tabular-nums">
                  {q.data.total_assets}
                </td>
              </tr>
            </tbody>
          </table>
        </CardBody>
      </Card>

      <div className="space-y-4">
        <Card>
          <CardHeader title="Liabilities" />
          <CardBody>
            <table className="w-full text-sm">
              <tbody>
                {q.data.liabilities.map((l) => (
                  <tr key={l.code} className="border-b border-slate-100">
                    <td className="py-1 font-mono text-xs">{l.code}</td>
                    <td className="py-1">{l.name}</td>
                    <td className="py-1 text-right tabular-nums">{l.amount}</td>
                  </tr>
                ))}
                <tr className="font-semibold">
                  <td colSpan={2} className="py-2">
                    Total liabilities
                  </td>
                  <td className="py-2 text-right tabular-nums">
                    {q.data.total_liabilities}
                  </td>
                </tr>
              </tbody>
            </table>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Equity" />
          <CardBody>
            <table className="w-full text-sm">
              <tbody>
                {q.data.equity.map((l) => (
                  <tr key={l.code} className="border-b border-slate-100">
                    <td className="py-1 font-mono text-xs">{l.code}</td>
                    <td className="py-1">{l.name}</td>
                    <td className="py-1 text-right tabular-nums">{l.amount}</td>
                  </tr>
                ))}
                <tr className="border-b border-slate-100">
                  <td className="py-1"></td>
                  <td className="py-1">Retained earnings</td>
                  <td className="py-1 text-right tabular-nums">
                    {q.data.retained_earnings}
                  </td>
                </tr>
                <tr className="font-semibold">
                  <td colSpan={2} className="py-2">
                    Total equity
                  </td>
                  <td className="py-2 text-right tabular-nums">
                    {q.data.total_equity}
                  </td>
                </tr>
              </tbody>
            </table>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}

function DepartmentalPLTab({
  propertyId,
  dateFrom,
  dateTo,
}: {
  propertyId: string;
  dateFrom: string;
  dateTo: string;
}) {
  const q = useQuery({
    queryKey: ["report-dept-pl", propertyId, dateFrom, dateTo],
    queryFn: async () =>
      (
        await api.get<DepartmentalPLReport>("/api/v1/reports/departmental-pl", {
          params: { property_id: propertyId, date_from: dateFrom, date_to: dateTo },
        })
      ).data,
  });

  if (q.isLoading) return <p className="text-sm text-slate-400">Loading…</p>;
  if (q.error) return <ErrorText>{String(q.error)}</ErrorText>;
  if (!q.data) return null;

  return (
    <div className="table-wrapper">
      <table className="table">
        <thead>
          <tr>
            <th>Department</th>
            <th className="text-right">Revenue</th>
            <th className="text-right">Expense</th>
            <th className="text-right">Profit</th>
            <th className="text-right">Margin</th>
          </tr>
        </thead>
        <tbody>
          {q.data.departments.length === 0 && (
            <tr>
              <td colSpan={5} className="text-center text-slate-400">
                No postings in this period.
              </td>
            </tr>
          )}
          {q.data.departments.map((d) => (
            <tr key={d.department}>
              <td className="capitalize font-medium text-slate-900">
                {d.department}
              </td>
              <td className="text-right tabular-nums">{d.revenue}</td>
              <td className="text-right tabular-nums">{d.expense}</td>
              <td
                className={`text-right tabular-nums font-medium ${
                  Number(d.profit) < 0 ? "text-red-600" : "text-emerald-700"
                }`}
              >
                {d.profit}
              </td>
              <td className="text-right tabular-nums">{d.margin_pct}%</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function FinancialRatiosTab({
  propertyId,
  dateFrom,
  dateTo,
}: {
  propertyId: string;
  dateFrom: string;
  dateTo: string;
}) {
  const q = useQuery({
    queryKey: ["report-financial-ratios", propertyId, dateFrom, dateTo],
    queryFn: async () =>
      (
        await api.get<FinancialRatiosReport>("/api/v1/reports/financial-ratios", {
          params: { property_id: propertyId, date_from: dateFrom, date_to: dateTo },
        })
      ).data,
  });

  if (q.isLoading) return <p className="text-sm text-slate-400">Loading…</p>;
  if (q.error) return <ErrorText>{String(q.error)}</ErrorText>;
  if (!q.data) return null;

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <KpiCard
        label="GOP margin"
        value={`${q.data.gop_margin_pct}%`}
        sub={`Net income ${q.data.net_income}`}
      />
      <KpiCard
        label="Payroll %"
        value={`${q.data.payroll_pct}%`}
        sub={`Payroll ${q.data.payroll}`}
      />
      <KpiCard
        label="Cost of sales %"
        value={`${q.data.cogs_pct}%`}
        sub={`COGS ${q.data.cogs}`}
      />
      <KpiCard label="RevPAR" value={q.data.revpar} />
      <KpiCard label="Total revenue" value={q.data.total_revenue} />
      <KpiCard
        label="Net income"
        value={q.data.net_income}
        sub={Number(q.data.net_income) >= 0 ? "profit" : "loss"}
      />
    </div>
  );
}

/* ---------------- Shared ---------------- */

function KpiCard({
  label,
  value,
  sub,
}: {
  label: string;
  value: string;
  sub?: string;
}) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4">
      <div className="text-xs uppercase tracking-wide text-slate-500">
        {label}
      </div>
      <div className="mt-1 text-2xl font-semibold text-slate-900">{value}</div>
      {sub && <div className="mt-1 text-xs text-slate-400">{sub}</div>}
    </div>
  );
}