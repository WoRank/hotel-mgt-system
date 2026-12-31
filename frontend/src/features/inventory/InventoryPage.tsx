import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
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

  const createItem = useMutation({
    mutationFn: async () =>
      (await api.post<StockItem>("/api/v1/inventory/stock-items", {
        property_id: propertyId, name, unit, reorder_level: "0", is_active: true,
      })).data,
    onSuccess: () => {
      setName(""); setErr("");
      qc.invalidateQueries({ queryKey: ["stock-items", propertyId] });
    },
    onError: (e) => setErr(apiErrorMessage(e)),
  });

  return (
    <div>
      <h1 className="text-2xl font-semibold mb-4">Inventory</h1>

      <div className="bg-white rounded shadow p-4 mb-6">
        <h2 className="font-medium mb-2">Add stock item</h2>
        <div className="flex gap-2">
          <input placeholder="Name" value={name} onChange={(e) => setName(e.target.value)}
            className="border rounded px-2 py-1 text-sm" />
          <input placeholder="Unit" value={unit} onChange={(e) => setUnit(e.target.value)}
            className="border rounded px-2 py-1 text-sm w-24" />
          <Button onClick={() => createItem.mutate()} disabled={!name || createItem.isPending}>
            Add
          </Button>
        </div>
        {err && <ErrorText>{err}</ErrorText>}
      </div>

      <h2 className="text-xl font-semibold mb-2">Balances</h2>
      <table className="w-full bg-white rounded shadow text-sm mb-8">
        <thead className="bg-slate-100 text-left">
          <tr><th className="p-3">Item</th><th className="p-3">Quantity</th></tr>
        </thead>
        <tbody>
          {balances.data?.map((b) => (
            <tr key={b.stock_item_id} className="border-t">
              <td className="p-3 font-mono text-xs">{b.stock_item_id.slice(0, 8)}</td>
              <td className="p-3">{b.quantity}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2 className="text-xl font-semibold mb-2">Recent movements</h2>
      <table className="w-full bg-white rounded shadow text-sm">
        <thead className="bg-slate-100 text-left">
          <tr><th className="p-3">Type</th><th className="p-3">Qty</th><th className="p-3">Reason</th></tr>
        </thead>
        <tbody>
          {movements.data?.map((m) => (
            <tr key={m.id} className="border-t">
              <td className="p-3">{m.movement_type}</td>
              <td className="p-3">{m.quantity}</td>
              <td className="p-3">{m.reason ?? "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}