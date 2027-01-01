import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { api, apiErrorMessage } from "../../lib/api";
import type {
  LowStockRow, MovementType, StockBalance, StockCount, StockItem,
  StockMovement, Store, TransferResult,
} from "../../types/api";
import { Button, ErrorText } from "../../components/ui";
import { ReportsTab } from "./ReportsTab";

type View = "operations" | "reports";

export function InventoryPage({ propertyId }: { propertyId: string }) {
  const qc = useQueryClient();
  const [err, setErr] = useState("");
  const [view, setView] = useState<View>("operations");

  const stores = useQuery({
    queryKey: ["stores", propertyId],
    queryFn: async () =>
      (await api.get<Store[]>("/api/v1/stores", {
        params: { property_id: propertyId },
      })).data,
  });
  const [storeId, setStoreId] = useState("");

  const [name, setName] = useState("");
  const [unit, setUnit] = useState("pcs");
  const [reorder, setReorder] = useState("0");

  const items = useQuery({
    queryKey: ["stock-items", propertyId],
    queryFn: async () =>
      (await api.get<StockItem[]>("/api/v1/inventory/stock-items", {
        params: { property_id: propertyId },
      })).data,
  });

  const balances = useQuery({
    queryKey: ["stock-balances", storeId],
    enabled: !!storeId,
    queryFn: async () =>
      (await api.get<StockBalance[]>("/api/v1/inventory/balances", {
        params: { store_id: storeId },
      })).data,
  });

  const movements = useQuery({
    queryKey: ["stock-movements", storeId],
    enabled: !!storeId,
    queryFn: async () =>
      (await api.get<StockMovement[]>("/api/v1/inventory/movements", {
        params: { store_id: storeId },
      })).data,
  });

  const lowStock = useQuery({
    queryKey: ["low-stock", storeId],
    enabled: !!storeId,
    queryFn: async () =>
      (await api.get<LowStockRow[]>("/api/v1/inventory/low-stock", {
        params: { store_id: storeId },
      })).data,
  });

  const stockCounts = useQuery({
    queryKey: ["stock-counts", storeId],
    enabled: !!storeId,
    queryFn: async () =>
      (await api.get<StockCount[]>("/api/v1/inventory/stock-counts", {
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

  const [mv, setMv] = useState<{
    stock_item_id: string;
    movement_type: MovementType;
    quantity: string;
    unit_cost: string;
    reason: string;
  }>({
    stock_item_id: "",
    movement_type: "receipt",
    quantity: "",
    unit_cost: "",
    reason: "",
  });

  const createMovement = useMutation({
    mutationFn: async () => {
      const outflow =
        mv.movement_type === "issue" || mv.movement_type === "wastage" ||
        mv.movement_type === "return_to_supplier";
      const signed = outflow ? `-${mv.quantity.replace(/^-/, "")}` : mv.quantity;
      return (await api.post("/api/v1/inventory/movements", {
        store_id: storeId,
        stock_item_id: mv.stock_item_id,
        movement_type: mv.movement_type,
        quantity: signed,
        unit_cost: mv.movement_type === "receipt" && mv.unit_cost ? mv.unit_cost : null,
        reason: mv.reason || null,
      })).data;
    },
    onSuccess: () => {
      setMv({ stock_item_id: "", movement_type: "receipt", quantity: "", unit_cost: "", reason: "" });
      setErr("");
      qc.invalidateQueries({ queryKey: ["stock-balances", storeId] });
      qc.invalidateQueries({ queryKey: ["stock-movements", storeId] });
      qc.invalidateQueries({ queryKey: ["low-stock", storeId] });
      qc.invalidateQueries({ queryKey: ["report-valuation", storeId] });
    },
    onError: (e) => setErr(apiErrorMessage(e)),
  });

  const [tr, setTr] = useState({ to_store_id: "", stock_item_id: "", quantity: "", reason: "" });
  const createTransfer = useMutation({
    mutationFn: async () =>
      (await api.post<TransferResult>("/api/v1/inventory/transfers", {
        from_store_id: storeId,
        to_store_id: tr.to_store_id,
        stock_item_id: tr.stock_item_id,
        quantity: tr.quantity,
        reason: tr.reason || null,
      })).data,
    onSuccess: () => {
      const to = tr.to_store_id;
      setTr({ to_store_id: "", stock_item_id: "", quantity: "", reason: "" });
      setErr("");
      qc.invalidateQueries({ queryKey: ["stock-balances", storeId] });
      qc.invalidateQueries({ queryKey: ["stock-movements", storeId] });
      qc.invalidateQueries({ queryKey: ["stock-balances", to] });
      qc.invalidateQueries({ queryKey: ["stock-movements", to] });
    },
    onError: (e) => setErr(apiErrorMessage(e)),
  });

  const [countLines, setCountLines] = useState<{ stock_item_id: string; counted_quantity: string }[]>([]);
  const [countNotes, setCountNotes] = useState("");
  const createCount = useMutation({
    mutationFn: async () =>
      (await api.post<StockCount>("/api/v1/inventory/stock-counts", {
        store_id: storeId,
        notes: countNotes || null,
        lines: countLines.map((l) => ({
          stock_item_id: l.stock_item_id,
          counted_quantity: l.counted_quantity,
        })),
      })).data,
    onSuccess: () => {
      setCountLines([]); setCountNotes(""); setErr("");
      qc.invalidateQueries({ queryKey: ["stock-counts", storeId] });
      qc.invalidateQueries({ queryKey: ["stock-balances", storeId] });
      qc.invalidateQueries({ queryKey: ["stock-movements", storeId] });
      qc.invalidateQueries({ queryKey: ["report-variance", storeId] });
    },
    onError: (e) => setErr(apiErrorMessage(e)),
  });

  const busy =
    createItem.isPending || createMovement.isPending ||
    createTransfer.isPending || createCount.isPending;

  const otherStores = stores.data?.filter((s) => s.id !== storeId) ?? [];

  return (
    <div>
      <div className="flex justify-between items-center mb-4">
        <h1 className="text-2xl font-semibold">Inventory</h1>
        <div className="flex gap-1 text-sm">
          <button onClick={() => setView("operations")}
            className={`px-3 py-1 rounded ${view === "operations" ? "bg-slate-900 text-white" : "hover:bg-slate-100"}`}>
            Operations
          </button>
          <button onClick={() => setView("reports")}
            className={`px-3 py-1 rounded ${view === "reports" ? "bg-slate-900 text-white" : "hover:bg-slate-100"}`}>
            Reports
          </button>
        </div>
      </div>

      {/* Store selector */}
      <div className="bg-white rounded shadow p-4 mb-6">
        <h2 className="font-medium mb-2">Store</h2>
        <select value={storeId} onChange={(e) => setStoreId(e.target.value)}
          className="border rounded px-2 py-1 text-sm w-64">
          <option value="">Select a store…</option>
          {stores.data?.map((s) => (
            <option key={s.id} value={s.id}>{s.name}</option>
          ))}
        </select>
      </div>

      {err && <ErrorText>{err}</ErrorText>}

      {!storeId && (
        <p className="text-slate-500 mb-6">Select a store to manage stock or view reports.</p>
      )}

      {storeId && view === "reports" && (
        <ReportsTab storeId={storeId} />
      )}

      {storeId && view === "operations" && (
        <>
          {lowStock.data && lowStock.data.length > 0 && (
            <div className="bg-red-50 border border-red-200 rounded p-4 mb-6">
              <h2 className="font-medium text-red-800 mb-2">Low stock — reorder needed</h2>
              <table className="w-full text-sm">
                <thead className="text-left text-red-700">
                  <tr>
                    <th className="p-2">Item</th><th className="p-2">Balance</th>
                    <th className="p-2">Reorder</th><th className="p-2">Shortage</th>
                  </tr>
                </thead>
                <tbody>
                  {lowStock.data.map((r) => (
                    <tr key={r.stock_item_id} className="border-t border-red-100">
                      <td className="p-2">{r.stock_item_name} ({r.unit})</td>
                      <td className="p-2">{r.balance}</td>
                      <td className="p-2">{r.reorder_level}</td>
                      <td className="p-2 font-medium">{r.shortage}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Add item + movement + transfer + stocktake forms as in the previous version */}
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
              <Button onClick={() => createItem.mutate()} disabled={!name || busy}>
                {createItem.isPending ? "Adding…" : "Add"}
              </Button>
            </div>
          </div>

          <div className="bg-white rounded shadow p-4 mb-6">
            <h2 className="font-medium mb-2">Record stock movement</h2>
            <div className="grid grid-cols-5 gap-2">
              <select value={mv.stock_item_id}
                onChange={(e) => setMv({ ...mv, stock_item_id: e.target.value })}
                className="border rounded px-2 py-1 text-sm">
                <option value="">Item…</option>
                {items.data?.map((i) => (
                  <option key={i.id} value={i.id}>{i.name} ({i.unit})</option>
                ))}
              </select>
              <select value={mv.movement_type}
                onChange={(e) => setMv({ ...mv, movement_type: e.target.value as MovementType })}
                className="border rounded px-2 py-1 text-sm">
                <option value="receipt">Receipt (+)</option>
                <option value="issue">Issue (−)</option>
                <option value="adjustment">Adjustment</option>
                <option value="wastage">Wastage (−)</option>
                <option value="return_to_supplier">Return to supplier (−)</option>
              </select>
              <input type="number" step="0.001" placeholder="Quantity"
                value={mv.quantity}
                onChange={(e) => setMv({ ...mv, quantity: e.target.value })}
                className="border rounded px-2 py-1 text-sm" />
              <input type="number" step="0.01" placeholder="Unit cost (receipts)"
                value={mv.unit_cost}
                onChange={(e) => setMv({ ...mv, unit_cost: e.target.value })}
                disabled={mv.movement_type !== "receipt"}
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

          {otherStores.length > 0 && (
            <div className="bg-white rounded shadow p-4 mb-6">
              <h2 className="font-medium mb-2">Transfer to another store</h2>
              <div className="grid grid-cols-4 gap-2">
                <select value={tr.to_store_id}
                  onChange={(e) => setTr({ ...tr, to_store_id: e.target.value })}
                  className="border rounded px-2 py-1 text-sm">
                  <option value="">Destination…</option>
                  {otherStores.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
                <select value={tr.stock_item_id}
                  onChange={(e) => setTr({ ...tr, stock_item_id: e.target.value })}
                  className="border rounded px-2 py-1 text-sm">
                  <option value="">Item…</option>
                  {items.data?.map((i) => (
                    <option key={i.id} value={i.id}>{i.name} ({i.unit})</option>
                  ))}
                </select>
                <input type="number" step="0.001" placeholder="Quantity"
                  value={tr.quantity}
                  onChange={(e) => setTr({ ...tr, quantity: e.target.value })}
                  className="border rounded px-2 py-1 text-sm" />
                <input placeholder="Reason" value={tr.reason}
                  onChange={(e) => setTr({ ...tr, reason: e.target.value })}
                  className="border rounded px-2 py-1 text-sm" />
              </div>
              <Button className="mt-2" onClick={() => createTransfer.mutate()}
                disabled={!tr.to_store_id || !tr.stock_item_id || !tr.quantity || busy}>
                {createTransfer.isPending ? "Transferring…" : "Transfer"}
              </Button>
            </div>
          )}

          <div className="bg-white rounded shadow p-4 mb-6">
            <h2 className="font-medium mb-2">Stocktake</h2>
            {countLines.map((l, i) => (
              <div key={i} className="grid grid-cols-3 gap-2 mb-2">
                <select value={l.stock_item_id}
                  onChange={(e) => {
                    const next = [...countLines];
                    next[i] = { ...next[i], stock_item_id: e.target.value };
                    setCountLines(next);
                  }}
                  className="border rounded px-2 py-1 text-sm">
                  <option value="">Item…</option>
                  {items.data?.map((it) => (
                    <option key={it.id} value={it.id}>{it.name} ({it.unit})</option>
                  ))}
                </select>
                <input type="number" step="0.001" placeholder="Counted qty"
                  value={l.counted_quantity}
                  onChange={(e) => {
                    const next = [...countLines];
                    next[i] = { ...next[i], counted_quantity: e.target.value };
                    setCountLines(next);
                  }}
                  className="border rounded px-2 py-1 text-sm" />
                <button onClick={() => setCountLines(countLines.filter((_, idx) => idx !== i))}
                  className="text-sm text-red-600 hover:underline text-left">Remove</button>
              </div>
            ))}
            <div className="flex gap-2 mt-2 items-center">
              <Button onClick={() => setCountLines([...countLines, { stock_item_id: "", counted_quantity: "" }])}>
                + Add line
              </Button>
              <input placeholder="Notes (optional)" value={countNotes}
                onChange={(e) => setCountNotes(e.target.value)}
                className="border rounded px-2 py-1 text-sm" />
              <Button onClick={() => createCount.mutate()}
                disabled={countLines.length === 0 || busy}>
                {createCount.isPending ? "Posting…" : "Post stocktake"}
              </Button>
            </div>
          </div>

          <h2 className="text-xl font-semibold mb-2">Balances</h2>
          <table className="w-full bg-white rounded shadow text-sm mb-8">
            <thead className="bg-slate-100 text-left">
              <tr>
                <th className="p-3">Item</th><th className="p-3">Unit</th>
                <th className="p-3">Quantity</th><th className="p-3">Reorder level</th>
              </tr>
            </thead>
            <tbody>
              {balances.data?.length === 0 && (
                <tr><td className="p-3 text-slate-500" colSpan={4}>No balances yet.</td></tr>
              )}
              {balances.data?.map((b) => {
                const item = itemById.get(b.stock_item_id);
                const low = item && Number(b.quantity) <= Number(item.reorder_level);
                return (
                  <tr key={b.stock_item_id} className="border-t">
                    <td className="p-3">{item?.name ?? b.stock_item_id.slice(0, 8)}</td>
                    <td className="p-3">{item?.unit ?? "—"}</td>
                    <td className="p-3">
                      <span className={low ? "text-red-600 font-medium" : ""}>{b.quantity}</span>
                    </td>
                    <td className="p-3">{item?.reorder_level ?? "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          <h2 className="text-xl font-semibold mb-2">Recent movements</h2>
          <table className="w-full bg-white rounded shadow text-sm">
            <thead className="bg-slate-100 text-left">
              <tr>
                <th className="p-3">Item</th><th className="p-3">Type</th>
                <th className="p-3">Qty</th><th className="p-3">Reason</th>
                <th className="p-3">When</th>
              </tr>
            </thead>
            <tbody>
              {movements.data?.map((m) => {
                const item = itemById.get(m.stock_item_id);
                return (
                  <tr key={m.id} className="border-t">
                    <td className="p-3">{item?.name ?? m.stock_item_id.slice(0, 8)}</td>
                    <td className="p-3">{m.movement_type}</td>
                    <td className="p-3">{m.quantity}</td>
                    <td className="p-3">{m.reason ?? "—"}</td>
                    <td className="p-3 text-xs text-slate-500">
                      {new Date(m.created_at).toLocaleString()}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </>
      )}
    </div>
  );
}