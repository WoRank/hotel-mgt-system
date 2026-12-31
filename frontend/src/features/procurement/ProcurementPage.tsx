import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { api, apiErrorMessage } from "../../lib/api";
import type {
  GoodsReceivedNote, PurchaseOrder, StockItem, Supplier,
} from "../../types/api";
import { Button, ErrorText, Input, Label } from "../../components/ui";

type PoLine = { stock_item_id: string; quantity: string; unit_cost: string };

export function ProcurementPage({
  propertyId,
  storeId,
}: {
  propertyId: string;
  storeId: string;
}) {
  const qc = useQueryClient();
  const [err, setErr] = useState("");

  // ---- Suppliers ----
  const [sup, setSup] = useState({
    name: "", contact_name: "", phone: "", email: "",
  });

  const suppliers = useQuery({
    queryKey: ["suppliers", propertyId],
    queryFn: async () =>
      (await api.get<Supplier[]>("/api/v1/procurement/suppliers", {
        params: { property_id: propertyId },
      })).data,
  });

  const createSupplier = useMutation({
    mutationFn: async () =>
      (await api.post<Supplier>("/api/v1/procurement/suppliers", {
        property_id: propertyId,
        name: sup.name,
        contact_name: sup.contact_name || null,
        phone: sup.phone || null,
        email: sup.email || null,
      })).data,
    onSuccess: () => {
      setSup({ name: "", contact_name: "", phone: "", email: "" });
      setErr("");
      qc.invalidateQueries({ queryKey: ["suppliers", propertyId] });
    },
    onError: (e) => setErr(apiErrorMessage(e)),
  });

  // ---- Stock items (for PO lines) ----
  const stockItems = useQuery({
    queryKey: ["stock-items", propertyId],
    queryFn: async () =>
      (await api.get<StockItem[]>("/api/v1/inventory/stock-items", {
        params: { property_id: propertyId },
      })).data,
  });

  const supplierById = useMemo(() => {
    const m = new Map<string, Supplier>();
    suppliers.data?.forEach((s) => m.set(s.id, s));
    return m;
  }, [suppliers.data]);

  // ---- Purchase orders ----
  const orders = useQuery({
    queryKey: ["purchase-orders", propertyId],
    queryFn: async () =>
      (await api.get<PurchaseOrder[]>("/api/v1/procurement/purchase-orders", {
        params: { property_id: propertyId },
      })).data,
  });

  const [po, setPo] = useState({
    supplier_id: "",
    expected_date: "",
    lines: [] as PoLine[],
  });

  const createPo = useMutation({
    mutationFn: async () =>
      (await api.post<PurchaseOrder>("/api/v1/procurement/purchase-orders", {
        property_id: propertyId,
        supplier_id: po.supplier_id,
        expected_date: po.expected_date || null,
        lines: po.lines.map((l) => ({
          stock_item_id: l.stock_item_id,
          quantity: l.quantity,
          unit_cost: l.unit_cost,
        })),
      })).data,
    onSuccess: () => {
      setPo({ supplier_id: "", expected_date: "", lines: [] });
      setErr("");
      qc.invalidateQueries({ queryKey: ["purchase-orders", propertyId] });
    },
    onError: (e) => setErr(apiErrorMessage(e)),
  });

  const sendPo = useMutation({
    mutationFn: async (id: string) =>
      (await api.post<PurchaseOrder>(`/api/v1/procurement/purchase-orders/${id}/send`)).data,
    onSuccess: () => {
      setErr("");
      qc.invalidateQueries({ queryKey: ["purchase-orders", propertyId] });
    },
    onError: (e) => setErr(apiErrorMessage(e)),
  });

  function addLine() {
    setPo((p) => ({ ...p, lines: [...p.lines, { stock_item_id: "", quantity: "1", unit_cost: "0" }] }));
  }
  function setLine(i: number, patch: Partial<PoLine>) {
    setPo((p) => ({
      ...p,
      lines: p.lines.map((l, idx) => (idx === i ? { ...l, ...patch } : l)),
    }));
  }
  function removeLine(i: number) {
    setPo((p) => ({ ...p, lines: p.lines.filter((_, idx) => idx !== i) }));
  }

  // ---- Goods received notes ----
  const grns = useQuery({
    queryKey: ["grns", propertyId],
    queryFn: async () =>
      (await api.get<GoodsReceivedNote[]>("/api/v1/procurement/goods-received")).data,
  });

  const [grn, setGrn] = useState({ purchase_order_id: "", notes: "" });

  const createGrn = useMutation({
    mutationFn: async () =>
      (await api.post<GoodsReceivedNote>("/api/v1/procurement/goods-received", {
        purchase_order_id: grn.purchase_order_id,
        store_id: storeId,
        notes: grn.notes || null,
      })).data,
    onSuccess: () => {
      setGrn({ purchase_order_id: "", notes: "" });
      setErr("");
      qc.invalidateQueries({ queryKey: ["grns", propertyId] });
      qc.invalidateQueries({ queryKey: ["purchase-orders", propertyId] });
      qc.invalidateQueries({ queryKey: ["stock-balances", storeId] });
      qc.invalidateQueries({ queryKey: ["stock-movements", storeId] });
    },
    onError: (e) => setErr(apiErrorMessage(e)),
  });

  const busy =
    createSupplier.isPending || createPo.isPending ||
    sendPo.isPending || createGrn.isPending;

  // Only POs that can be received (sent or draft) show in the GRN dropdown
  const receivableOrders = orders.data?.filter(
    (o) => o.status === "sent" || o.status === "draft"
  ) ?? [];

  return (
    <div>
      <h1 className="text-2xl font-semibold mb-4">Procurement</h1>
      {err && <ErrorText>{err}</ErrorText>}

      {/* Suppliers */}
      <div className="bg-white rounded shadow p-4 mb-6">
        <h2 className="font-medium mb-2">Add supplier</h2>
        <div className="grid grid-cols-4 gap-2">
          <div><Label>Name</Label>
            <Input value={sup.name} onChange={(e) => setSup({ ...sup, name: e.target.value })} /></div>
          <div><Label>Contact</Label>
            <Input value={sup.contact_name}
              onChange={(e) => setSup({ ...sup, contact_name: e.target.value })} /></div>
          <div><Label>Phone</Label>
            <Input value={sup.phone} onChange={(e) => setSup({ ...sup, phone: e.target.value })} /></div>
          <div><Label>Email</Label>
            <Input value={sup.email} onChange={(e) => setSup({ ...sup, email: e.target.value })} /></div>
        </div>
        <Button className="mt-2" onClick={() => createSupplier.mutate()}
          disabled={!sup.name || busy}>
          {createSupplier.isPending ? "Adding…" : "Add supplier"}
        </Button>
      </div>

      <h2 className="text-xl font-semibold mb-2">Suppliers</h2>
      <table className="w-full bg-white rounded shadow text-sm mb-8">
        <thead className="bg-slate-100 text-left">
          <tr><th className="p-3">Name</th><th className="p-3">Contact</th>
            <th className="p-3">Phone</th><th className="p-3">Email</th></tr>
        </thead>
        <tbody>
          {suppliers.isLoading && (
            <tr><td className="p-3 text-slate-500" colSpan={4}>Loading suppliers…</td></tr>
          )}
          {suppliers.data?.length === 0 && (
            <tr><td className="p-3 text-slate-500" colSpan={4}>No suppliers yet.</td></tr>
          )}
          {suppliers.data?.map((s) => (
            <tr key={s.id} className="border-t">
              <td className="p-3">{s.name}</td>
              <td className="p-3">{s.contact_name ?? "—"}</td>
              <td className="p-3">{s.phone ?? "—"}</td>
              <td className="p-3">{s.email ?? "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {/* Purchase order builder */}
      <div className="bg-white rounded shadow p-4 mb-6">
        <h2 className="font-medium mb-2">New purchase order</h2>
        <div className="grid grid-cols-3 gap-2 mb-3">
          <div>
            <Label>Supplier</Label>
            <select className="w-full border rounded px-2 py-1 text-sm"
              value={po.supplier_id}
              onChange={(e) => setPo({ ...po, supplier_id: e.target.value })}>
              <option value="">Select…</option>
              {suppliers.data?.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>
          <div>
            <Label>Expected date</Label>
            <Input type="date" value={po.expected_date}
              onChange={(e) => setPo({ ...po, expected_date: e.target.value })} />
          </div>
          <div className="flex items-end">
            <Button onClick={addLine} className="w-full">+ Add line</Button>
          </div>
        </div>

        {po.lines.map((l, i) => (
          <div key={i} className="grid grid-cols-4 gap-2 mb-2 items-center">
            <select className="border rounded px-2 py-1 text-sm"
              value={l.stock_item_id}
              onChange={(e) => setLine(i, { stock_item_id: e.target.value })}>
              <option value="">Item…</option>
              {stockItems.data?.map((it) => (
                <option key={it.id} value={it.id}>{it.name} ({it.unit})</option>
              ))}
            </select>
            <input type="number" step="0.001" placeholder="Qty" value={l.quantity}
              onChange={(e) => setLine(i, { quantity: e.target.value })}
              className="border rounded px-2 py-1 text-sm" />
            <input type="number" step="0.01" placeholder="Unit cost" value={l.unit_cost}
              onChange={(e) => setLine(i, { unit_cost: e.target.value })}
              className="border rounded px-2 py-1 text-sm" />
            <button onClick={() => removeLine(i)}
              className="text-sm text-red-600 hover:underline text-left">Remove</button>
          </div>
        ))}

        <Button className="mt-2" onClick={() => createPo.mutate()}
          disabled={!po.supplier_id || po.lines.length === 0 || busy}>
          {createPo.isPending ? "Creating…" : "Create purchase order"}
        </Button>
      </div>

      <h2 className="text-xl font-semibold mb-2">Purchase orders</h2>
      <table className="w-full bg-white rounded shadow text-sm mb-8">
        <thead className="bg-slate-100 text-left">
          <tr><th className="p-3">ID</th><th className="p-3">Supplier</th>
            <th className="p-3">Status</th><th className="p-3">Date</th>
            <th className="p-3">Lines</th><th className="p-3" /></tr>
        </thead>
        <tbody>
          {orders.isLoading && (
            <tr><td className="p-3 text-slate-500" colSpan={6}>Loading orders…</td></tr>
          )}
          {orders.data?.length === 0 && (
            <tr><td className="p-3 text-slate-500" colSpan={6}>No purchase orders yet.</td></tr>
          )}
          {orders.data?.map((o) => (
            <tr key={o.id} className="border-t">
              <td className="p-3 font-mono text-xs">{o.id.slice(0, 8)}</td>
              <td className="p-3">{supplierById.get(o.supplier_id)?.name ?? o.supplier_id.slice(0, 8)}</td>
              <td className="p-3">{o.status}</td>
              <td className="p-3">{o.order_date}</td>
              <td className="p-3">{o.lines.length}</td>
              <td className="p-3">
                {o.status === "draft" && (
                  <Button onClick={() => sendPo.mutate(o.id)} disabled={busy}>
                    {sendPo.isPending ? "…" : "Send"}
                  </Button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {/* Goods received */}
      <div className="bg-white rounded shadow p-4 mb-6">
        <h2 className="font-medium mb-2">Record goods received</h2>
        <div className="grid grid-cols-3 gap-2">
          <div>
            <Label>Purchase order</Label>
            <select className="w-full border rounded px-2 py-1 text-sm"
              value={grn.purchase_order_id}
              onChange={(e) => setGrn({ ...grn, purchase_order_id: e.target.value })}>
              <option value="">Select…</option>
              {receivableOrders.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.id.slice(0, 8)} — {supplierById.get(o.supplier_id)?.name ?? "?"} ({o.status})
                </option>
              ))}
            </select>
          </div>
          <div><Label>Notes</Label>
            <Input value={grn.notes} onChange={(e) => setGrn({ ...grn, notes: e.target.value })} /></div>
          <div className="flex items-end">
            <Button onClick={() => createGrn.mutate()}
              disabled={!grn.purchase_order_id || !storeId || busy}>
              {createGrn.isPending ? "Recording…" : "Record"}
            </Button>
          </div>
        </div>
      </div>

      <h2 className="text-xl font-semibold mb-2">Goods received notes</h2>
      <table className="w-full bg-white rounded shadow text-sm">
        <thead className="bg-slate-100 text-left">
          <tr><th className="p-3">ID</th><th className="p-3">PO</th>
            <th className="p-3">Received</th><th className="p-3">Notes</th></tr>
        </thead>
        <tbody>
          {grns.data?.length === 0 && (
            <tr><td className="p-3 text-slate-500" colSpan={4}>No GRNs yet.</td></tr>
          )}
          {grns.data?.map((g) => (
            <tr key={g.id} className="border-t">
              <td className="p-3 font-mono text-xs">{g.id.slice(0, 8)}</td>
              <td className="p-3 font-mono text-xs">{g.purchase_order_id.slice(0, 8)}</td>
              <td className="p-3 text-xs">{new Date(g.received_at).toLocaleString()}</td>
              <td className="p-3">{g.notes ?? "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}