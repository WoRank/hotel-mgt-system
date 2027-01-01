import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api, apiErrorMessage } from "../../lib/api";
import type {
  BarSummary,
  OpenBottleWithItem,
  StockItem,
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
  Select,
} from "../../components/ui";

export function BarPage({
  storeId,
  propertyId,
}: {
  storeId: string;
  propertyId: string;
}) {
  const qc = useQueryClient();
  const [err, setErr] = useState("");

  const summary = useQuery({
    queryKey: ["bar-summary", storeId],
    queryFn: async () =>
      (await api.get<BarSummary>("/api/v1/bar/summary", {
        params: { store_id: storeId },
      })).data,
  });

  const bottles = useQuery({
    queryKey: ["bar-bottles", storeId],
    queryFn: async () =>
      (await api.get<OpenBottleWithItem[]>("/api/v1/bar/bottles", {
        params: { store_id: storeId },
      })).data,
  });

  const barItems = useQuery({
    queryKey: ["stock-items", propertyId],
    queryFn: async () =>
      (await api.get<StockItem[]>("/api/v1/inventory/stock-items", {
        params: { property_id: propertyId },
      })).data,
  });

  const openBottle = useMutation({
    mutationFn: async (stockItemId: string) =>
      (await api.post("/api/v1/bar/bottles/open", {
        stock_item_id: stockItemId,
        store_id: storeId,
      })).data,
    onSuccess: () => {
      setErr("");
      qc.invalidateQueries({ queryKey: ["bar-bottles", storeId] });
      qc.invalidateQueries({ queryKey: ["bar-summary", storeId] });
    },
    onError: (e) => setErr(apiErrorMessage(e)),
  });

  const [openItem, setOpenItem] = useState("");

  return (
    <div>
      <PageHeader
        title="Bar inventory"
        subtitle="Open bottles, pours and expiry"
      />
      {err && <ErrorText>{err}</ErrorText>}

      {summary.data && (
        <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat label="Open bottles" value={String(summary.data.open_bottles)} />
          <Stat label="Sealed items" value={String(summary.data.sealed_items)} />
          <Stat
            label="Expired"
            value={String(summary.data.expired_bottles)}
            tone={summary.data.expired_bottles > 0 ? "danger" : "neutral"}
          />
          <Stat label="Open ml" value={String(summary.data.total_open_ml)} />
        </div>
      )}

      <Card className="mb-4">
        <CardHeader title="Open a bottle" />
        <CardBody>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <div className="flex-1">
              <Label>Bar stock item</Label>
              <Select
                value={openItem}
                onChange={(e) => setOpenItem(e.target.value)}
              >
                <option value="">Select item…</option>
                {barItems.data
                  ?.filter((i) => i.is_bar_item)
                  .map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.name} ({i.unit})
                    </option>
                  ))}
              </Select>
            </div>
            <Button
              onClick={() => openBottle.mutate(openItem)}
              disabled={!openItem || openBottle.isPending}
            >
              {openBottle.isPending ? "Opening…" : "Open bottle"}
            </Button>
          </div>
        </CardBody>
      </Card>

      <h2 className="mb-2 text-lg font-semibold text-slate-900">
        Open bottles
      </h2>
      <div className="table-wrapper">
        <table className="table">
          <thead>
            <tr>
              <th>Item</th>
              <th>Remaining</th>
              <th>Left</th>
              <th className="hide-sm">Opened</th>
              <th className="hide-sm">Expires</th>
              <th className="text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {bottles.data?.length === 0 && (
              <tr>
                <td colSpan={6} className="text-center text-slate-400">
                  No open bottles.
                </td>
              </tr>
            )}
            {bottles.data?.map((b) => (
              <tr key={b.id}>
                <td className="font-medium text-slate-900">{b.item_name}</td>
                <td className="tabular-nums">
                  {b.remaining_ml} / {b.initial_ml} ml
                </td>
                <td>
                  {b.is_expired ? (
                    <Badge tone="danger">expired</Badge>
                  ) : b.percent_left <= 20 ? (
                    <Badge tone="warning">
                      {b.percent_left.toFixed(0)}%
                    </Badge>
                  ) : (
                    <Badge tone="success">
                      {b.percent_left.toFixed(0)}%
                    </Badge>
                  )}
                </td>
                <td className="hide-sm text-xs">
                  {new Date(b.opened_at).toLocaleDateString()}
                </td>
                <td className="hide-sm text-xs">
                  {b.expires_at
                    ? new Date(b.expires_at).toLocaleDateString()
                    : "—"}
                </td>
                <td>
                  <div className="flex justify-end gap-2">
                    <PourButton bottle={b} storeId={storeId} />
                    <CloseButton bottle={b} storeId={storeId} />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function PourButton({
  bottle,
  storeId,
}: {
  bottle: OpenBottleWithItem;
  storeId: string;
}) {
  const qc = useQueryClient();
  const [ml, setMl] = useState("30");
  const [open, setOpen] = useState(false);

  const pour = useMutation({
    mutationFn: async () =>
      (await api.post(`/api/v1/bar/bottles/${bottle.id}/pour`, {
        ml,
      })).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["bar-bottles", storeId] });
      qc.invalidateQueries({ queryKey: ["bar-summary", storeId] });
      setOpen(false);
    },
  });

  if (!open) {
    return (
      <Button size="sm" onClick={() => setOpen(true)}>
        Pour
      </Button>
    );
  }
  return (
    <div className="flex items-center gap-2">
      <Input
        type="number"
        step="5"
        value={ml}
        onChange={(e) => setMl(e.target.value)}
        className="w-20"
      />
      <Button size="sm" onClick={() => pour.mutate()} disabled={pour.isPending}>
        Confirm
      </Button>
      <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>
        ×
      </Button>
    </div>
  );
}

function CloseButton({
  bottle,
  storeId,
}: {
  bottle: OpenBottleWithItem;
  storeId: string;
}) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);

  const close = useMutation({
    mutationFn: async () =>
      (await api.post(`/api/v1/bar/bottles/${bottle.id}/close`, {
        reason: "finished",
        discarded_ml: null,
      })).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["bar-bottles", storeId] });
      qc.invalidateQueries({ queryKey: ["bar-summary", storeId] });
      setOpen(false);
    },
  });

  if (!open) {
    return (
      <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>
        Close
      </Button>
    );
  }
  return (
    <div className="flex items-center gap-2">
      <Button size="sm" variant="danger" onClick={() => close.mutate()}>
        Confirm close
      </Button>
      <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>
        ×
      </Button>
    </div>
  );
}

function Stat({
  label,
  value,
  tone = "neutral",
}: {
  label: string;
  value: string;
  tone?: "neutral" | "danger";
}) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-3">
      <div className="text-xs uppercase tracking-wide text-slate-500">
        {label}
      </div>
      <div
        className={`text-lg font-semibold ${
          tone === "danger" ? "text-red-600" : "text-slate-900"
        }`}
      >
        {value}
      </div>
    </div>
  );
}