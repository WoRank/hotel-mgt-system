import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { api } from "../../lib/api";
import { currentUser } from "../../lib/auth";
import type { DashboardSummary } from "../../types/api";
import {
  Button,
  Card,
  CardBody,
  ErrorText,
  PageHeader,
} from "../../components/ui";

export function DashboardPage({ propertyId }: { propertyId: string }) {
  const user = currentUser() as { role: string; full_name?: string; email?: string } | null;
  const role = user?.role ?? "";

  const summary = useQuery({
    queryKey: ["dashboard-summary", propertyId],
    queryFn: async () =>
      (await api.get<DashboardSummary>("/api/v1/dashboard/summary", {
        params: { property_id: propertyId },
      })).data,
  });

  const s = summary.data;

  return (
    <div>
      <PageHeader
        title={`Dashboard`}
        subtitle={s?.greeting ?? `Welcome, ${user?.full_name ?? user?.email ?? ""}`}
      />

      {summary.error && <ErrorText>{String(summary.error)}</ErrorText>}

      {s && (
        <>
          {/* Front desk stats — everyone */}
          {(role === "front_desk" || role === "reception_supervisor" ||
            role === "general_manager" || role === "super_admin") && (
            <Section title="Front desk — today">
              <Kpi label="Arrivals" value={s.arrivals_today} hint="Confirmed, checking in today" />
              <Kpi label="Departures" value={s.departures_today} hint="Checked in, checking out today" />
              <Kpi label="In-house" value={s.in_house} />
              <Kpi label="Pending" value={s.pending_reservations} tone="warning" />
            </Section>
          )}

          {/* Room status */}
          {(role !== "cashier" && role !== "storekeeper") && (
            <Section title="Rooms">
              <Kpi label="Total" value={s.rooms_total} />
              <Kpi label="Available" value={s.rooms_available} tone="success" />
              <Kpi label="Occupied" value={s.rooms_occupied} tone="info" />
              <Kpi label="Dirty" value={s.rooms_dirty} tone={s.rooms_dirty > 0 ? "warning" : "neutral"} />
            </Section>
          )}

          {/* F&B stats */}
          {(role === "cashier" || role === "reception_supervisor" ||
            role === "general_manager" || role === "super_admin") && (
            <Section title="Food & Beverage">
              <Kpi label="Open shifts" value={s.open_shifts} tone={s.open_shifts > 0 ? "info" : "neutral"} />
              <Kpi label="Orders today" value={s.pos_orders_today} />
              <Kpi label="Revenue today" value={s.pos_revenue_today} />
            </Section>
          )}

          {/* Inventory / bar */}
          {(role === "storekeeper" || role === "general_manager" || role === "super_admin") && (
            <Section title="Inventory & Bar">
              <Kpi label="Low stock items" value={s.low_stock_items}
                tone={s.low_stock_items > 0 ? "danger" : "success"} />
              <Kpi label="Open bottles" value={s.bar_open_bottles} />
              <Kpi label="Expired bottles" value={s.bar_expired_bottles}
                tone={s.bar_expired_bottles > 0 ? "danger" : "neutral"} />
            </Section>
          )}

          {/* Finance — admins/managers/auditor */}
          {(role === "super_admin" || role === "general_manager" ||
            role === "auditor" || role === "accountant") && (
            <Section title="Finance — month to date">
              <Kpi label="Revenue" value={s.revenue_mtd} tone="success" />
              <Kpi label="Expense" value={s.expense_mtd} tone="danger" />
              <Kpi label="Net income" value={s.net_income_mtd}
                tone={Number(s.net_income_mtd) >= 0 ? "success" : "danger"} />
              <Kpi label="Occupancy" value={`${s.occupancy_pct}%`} hint="Last 30 days" />
              <Kpi label="ADR" value={s.adr} />
              <Kpi label="RevPAR" value={s.revpar} />
            </Section>
          )}

          {/* Quick actions */}
          <Section title="Quick actions">
            <div className="flex flex-wrap gap-2">
              <Link to="/reservations"><Button variant="secondary" size="sm">Reservations</Button></Link>
              <Link to="/rooms"><Button variant="secondary" size="sm">Rooms</Button></Link>
              <Link to="/guests"><Button variant="secondary" size="sm">Guests</Button></Link>
              {(role === "front_desk" || role === "reception_supervisor" ||
                role === "general_manager" || role === "super_admin") && (
                <Link to="/housekeeping"><Button variant="secondary" size="sm">Housekeeping</Button></Link>
              )}
              {(role === "cashier" || role === "general_manager" || role === "super_admin") && (
                <>
                  <Link to="/pos"><Button variant="secondary" size="sm">POS</Button></Link>
                  <Link to="/shifts"><Button variant="secondary" size="sm">Shifts</Button></Link>
                </>
              )}
              {(role === "storekeeper" || role === "general_manager" || role === "super_admin") && (
                <>
                  <Link to="/inventory"><Button variant="secondary" size="sm">Inventory</Button></Link>
                  <Link to="/bar"><Button variant="secondary" size="sm">Bar</Button></Link>
                  <Link to="/procurement"><Button variant="secondary" size="sm">Procurement</Button></Link>
                </>
              )}
              {(role === "super_admin" || role === "general_manager" || role === "auditor") && (
                <>
                  <Link to="/accounting"><Button variant="secondary" size="sm">Accounting</Button></Link>
                  <Link to="/reports"><Button variant="secondary" size="sm">Reports</Button></Link>
                </>
              )}
              {role === "super_admin" && (
                <Link to="/users"><Button variant="secondary" size="sm">Users</Button></Link>
              )}
            </div>
          </Section>
        </>
      )}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mb-6">
      <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-400">
        {title}
      </h2>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {children}
      </div>
    </div>
  );
}

function Kpi({
  label,
  value,
  hint,
  tone = "neutral",
}: {
  label: string;
  value: string | number;
  hint?: string;
  tone?: "neutral" | "success" | "warning" | "danger" | "info";
}) {
  const toneClass =
    tone === "success" ? "text-emerald-700" :
    tone === "warning" ? "text-amber-700" :
    tone === "danger" ? "text-red-600" :
    tone === "info" ? "text-brand-700" : "text-slate-900";
  return (
    <Card>
      <CardBody>
        <div className="text-xs uppercase tracking-wide text-slate-500">{label}</div>
        <div className={`mt-1 text-2xl font-semibold tabular-nums ${toneClass}`}>
          {value}
        </div>
        {hint && <div className="mt-1 text-xs text-slate-400">{hint}</div>}
      </CardBody>
    </Card>
  );
}