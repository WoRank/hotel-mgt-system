import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { api, apiErrorMessage } from "../../lib/api";
import type { StockBalance, StockItem, StockMovement } from "../../types/api";
import { Button, ErrorText } from "../../components/ui";

export function InventoryPage({
  propertyId,
  storeId,
}: {
  propertyId: string;
  storeId: string;
}) {
  const qc = useQueryClient();
  const [err, setErr] = useState("");

  const [name, setName] = useState("");
  const [unit, setUnit] = useState("pcs");
  const [reorder, setReorder] = useState("0");

  const [mv, setMv] = useState({
    stock_item_id: "",
    movement_type: "receipt",
    quantity: "",
    reason: "",
  });

  const items = useQuery({
    queryKey: ["stock-items", propertyId],
    queryFn: async () =>
      (await api.get<StockItem[]>("/api/v1/inventory/stock-items", {
        params: { property_id: propertyId },
      })).data,
  });

  const balances = useQuery({
    queryKey: ["stock-balances", storeId],
    queryFn: async () =>
      (await api.get<StockBalance[]>("/api/v1/inventory/balances", {
        params: { store_id: storeId },
      })).data,
  });

  const movements = useQuery({
    queryKey: ["stock-movements", storeId],
    queryFn: async () =>
      (await api.get<StockMovement[]>("/api/v1/inventory/movements", {
        params: { store_id: storeId },
      })).data,
  });

  const itemById = useMemo(() => {
    const map = new Map<string, StockItem>();
    items.data?.forEach((i) => map.set(i.id, i));
    return map;
  }, [items.data]);

  const createItem = useMutation({
    mutationFn: async () =>
      (await api.post<StockItem>("/api/v1/inventory/stock-items", {
        property_id: propertyId,
        name,
        unit,
        reorder_level: reorder || "0",
        is_active: true,
      })).data,
    onSuccess: () => {
      setName(""); setUnit("pcs"); setReorder("0"); setErr("");
      qc.invalidateQueries({ queryKey: ["stock-items", propertyId] });
    },
    onError: (e) => setErr(apiErrorMessage(e)),
  });

  const createMovement = useMutation({
    mutationFn: async () => {
      const signed =
        mv.movement_type === "issue"
          ? `-${mv.quantity.replace(/^-/, "")}`
          : mv.quantity;
      return (await api.post("/api/v1/inventory/movements", {
        store_id: storeId,
        stock_item_id: mv.stock_item_id,
        movement_type: mv.movement_type,
        quantity: signed,
        reason: mv.reason || null,
      })).data;
    },
    onSuccess: () => {
      setMv({ stock_item_id: "", movement_type: "receipt", quantity: "", reason: "" });
      setErr("");
      qc.invalidateQueries({ queryKey: ["stock-balances", storeId] });
      qc.invalidateQueries({ queryKey: ["stock-movements", storeId] });
    },
    onError: (e) => setErr(apiErrorMessage(e)),
  });

  const busy = createItem.isPending || createMovement.isPending;

  return (
    <div>
      <h1 className="text-2xl font-semibold mb-4">Inventory</h1>

      {err && <ErrorText>{err}</ErrorText>}

      {/* Add stock item */}
      <div className="bg-white rounded shadow p-4 mb-6">
        <h2 className="font-medium mb-2">Add stock item</h2>
        <div className="flex gap-2 flex-wrap">
          <input placeholder="Name" value={name} onChange={(e) => setName(e.target.value)}
            className="border rounded px-2 py-1 text-sm" />
          <input placeholder="Unit" value={unit} onChange={(e) => setUnit(e.target.value)}
            className="border rounded px-2 py-1 text-sm w-24" />
          <input placeholder="Reorder level" value={reorder}
            onChange={(e) => setReorder(e.target.value)}
            className="border rounded px-2 py-1 text-sm w-32" />
          <Button onClick={() => createItem.mutate()}
            disabled={!name || busy}>
            {createItem.isPending ? "Adding…" : "Add"}
          </Button>
        </div>
      </div>

      {/* Stock movement */}
      <div className="bg-white rounded shadow p-4 mb-6">
        <h2 className="font-medium mb-2">Record stock movement</h2>
        <div className="grid grid-cols-4 gap-2">
          <select value={mv.stock_item_id}
            onChange={(e) => setMv({ ...mv, stock_item_id: e.target.value })}
            className="border rounded px-2 py-1 text-sm">
            <option value="">Item…</option>
            {items.data?.map((i) => (
              <option key={i.id} value={i.id}>{i.name} ({i.unit})</option>
            ))}
          </select>
          <select value={mv.movement_type}
            onChange={(e) => setMv({ ...mv, movement_type: e.target.value })}
            className="border rounded px-2 py-1 text-sm">
            <option value="receipt">Receipt (+)</option>
            <option value="issue">Issue (−)</option>
            <option value="adjustment">Adjustment</option>
          </select>
          <input type="number" step="0.001" placeholder="Quantity"
            value={mv.quantity}
            onChange={(e) => setMv({ ...mv, quantity: e.target.value })}
            className="border rounded px-2 py-1 text-sm" />
          <input placeholder="Reason" value={mv.reason}
            onChange={(e) => setMv({ ...mv, reason: e.target.value })}
            className="border rounded px-2 py-1 text-sm" />
        </div>
        <Button className="mt-2" onClick={() => createMovement.mutate()}
          disabled={!mv.stock_item_id || !mv.quantity || busy}>
          {createMovement.isPending ? "Recording…" : "Record movement"}
        </Button>
      </div>

      {/* Balances */}
      <h2 className="text-xl font-semibold mb-2">Balances</h2>
      <table className="w-full bg-white rounded shadow text-sm mb-8">
        <thead className="bg-slate-100 text-left">
          <tr>
            <th className="p-3">Item</th>
            <th className="p-3">Unit</th>
            <th className="p-3">Quantity</th>
            <th className="p-3">Reorder level</th>
          </tr>
        </thead>
        <tbody>
          {balances.isLoading && (
            <tr><td className="p-3 text-slate-500" colSpan={4}>Loading balances…</td></tr>
          )}
          {balances.data?.length === 0 && (
            <tr><td className="p-3 text-slate-500" colSpan={4}>
              No stock balances yet. Record a receipt to create one.
            </td></tr>
          )}
          {balances.data?.map((b) => {
            const item = itemById.get(b.stock_item_id);
            const low = item && Number(b.quantity) <= Number(item.reorder_level);
            return (
              <tr key={b.stock_item_id} className="border-t">
                <td className="p-3">
                  {item ? item.name : <span className="font-mono text-xs">{b.stock_item_id.slice(0, 8)}</span>}
                </td>
                <td className="p-3">{item?.unit ?? "—"}</td>
                <td className="p-3">
                  <span className={low ? "text-red-600 font-medium" : ""}>
                    {b.quantity}
                  </span>
                  {low && <span className="ml-2 text-xs text-red-600">low</span>}
                </td>
                <td className="p-3">{item?.reorder_level ?? "—"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {/* Movements */}
      <h2 className="text-xl font-semibold mb-2">Recent movements</h2>
      <table className="w-full bg-white rounded shadow text-sm">
        <thead className="bg-slate-100 text-left">
          <tr>
            <th className="p-3">Item</th>
            <th className="p-3">Type</th>
            <th className="p-3">Qty</th>
            <th className="p-3">Reason</th>
            <th className="p-3">When</th>
          </tr>
        </thead>
        <tbody>
          {movements.isLoading && (
            <tr><td className="p-3 text-slate-500" colSpan={5}>Loading movements…</td></tr>
          )}
          {movements.data?.length === 0 && (
            <tr><td className="p-3 text-slate-500" colSpan={5}>No movements yet.</td></tr>
          )}
          {movements.data?.map((m) => {
            const item = itemById.get(m.stock_item_id);
            return (
              <tr key={m.id} className="border-t">
                <td className="p-3">
                  {item ? item.name : <span className="font-mono text-xs">{m.stock_item_id.slice(0, 8)}</span>}
                </td>
                <td className="p-3">{m.movement_type}</td>
                <td className="p-3">{m.quantity}</td>
                <td className="p-3">{m.reason ?? "—"}</td>
                <td className="p-3 text-slate-500 text-xs">
                  {new Date(m.created_at).toLocaleString()}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}