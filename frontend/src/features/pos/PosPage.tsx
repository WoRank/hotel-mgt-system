import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api, apiErrorMessage } from "../../lib/api";
import type { MenuItem, OrderCreate, PosOrder } from "../../types/api";
import { Button, ErrorText } from "../../components/ui";

type CartLine = { menu_item_id: string; quantity: number; name: string; price: string };

export function PosPage({ outletId }: { outletId: string }) {
  const qc = useQueryClient();
  const [cart, setCart] = useState<CartLine[]>([]);
  const [tableNumber, setTableNumber] = useState("");
  const [err, setErr] = useState("");

  const menu = useQuery({
    queryKey: ["menu-items", outletId],
    queryFn: async () =>
      (await api.get<MenuItem[]>(`/api/v1/pos/menu-items`, { params: { outlet_id: outletId } })).data,
  });

  const orders = useQuery({
    queryKey: ["pos-orders", outletId],
    queryFn: async () =>
      (await api.get<PosOrder[]>(`/api/v1/pos/orders`, { params: { outlet_id: outletId } })).data,
  });

  const createOrder = useMutation({
    mutationFn: async (payload: OrderCreate) =>
      (await api.post<PosOrder>("/api/v1/pos/orders", payload)).data,
    onSuccess: () => {
      setCart([]);
      setTableNumber("");
      setErr("");
      qc.invalidateQueries({ queryKey: ["pos-orders", outletId] });
    },
    onError: (e) => setErr(apiErrorMessage(e)),
  });

  const confirm = useMutation({
    mutationFn: async (id: string) =>
      (await api.post<PosOrder>(`/api/v1/pos/orders/${id}/confirm`)).data,
    onSuccess: () => {
      setErr("");
      qc.invalidateQueries({ queryKey: ["pos-orders", outletId] });
    },
    onError: (e) => setErr(apiErrorMessage(e)),
  });

  const pay = useMutation({
    mutationFn: async ({ id, amount }: { id: string; amount: string }) =>
      (await api.post<PosOrder>(`/api/v1/pos/orders/${id}/payments`, {
        method: "cash",
        amount,
        reference: null,
      })).data,
    onSuccess: () => {
      setErr("");
      qc.invalidateQueries({ queryKey: ["pos-orders", outletId] });
    },
    onError: (e) => setErr(apiErrorMessage(e)),
  });

  const voidOrder = useMutation({
    mutationFn: async (id: string) =>
      (await api.post<PosOrder>(`/api/v1/pos/orders/${id}/void`, null, {
        params: { reason: "void from UI" },
      })).data,
    onSuccess: () => {
      setErr("");
      qc.invalidateQueries({ queryKey: ["pos-orders", outletId] });
    },
    onError: (e) => setErr(apiErrorMessage(e)),
  });

  function add(item: MenuItem) {
    setCart((c) => {
      const existing = c.find((l) => l.menu_item_id === item.id);
      if (existing) {
        return c.map((l) =>
          l.menu_item_id === item.id ? { ...l, quantity: l.quantity + 1 } : l
        );
      }
      return [...c, { menu_item_id: item.id, quantity: 1, name: item.name, price: item.price }];
    });
  }

  function changeQty(menuItemId: string, delta: number) {
    setCart((c) =>
      c
        .map((l) =>
          l.menu_item_id === menuItemId ? { ...l, quantity: l.quantity + delta } : l
        )
        .filter((l) => l.quantity > 0)
    );
  }

  function submit() {
    if (cart.length === 0) return setErr("Cart is empty");
    createOrder.mutate({
      outlet_id: outletId,
      order_type: tableNumber ? "dine_in" : "takeaway",
      table_number: tableNumber || null,
      lines: cart.map((l) => ({ menu_item_id: l.menu_item_id, quantity: String(l.quantity) })),
    });
  }

  const busy =
    createOrder.isPending || confirm.isPending || pay.isPending || voidOrder.isPending;

  return (
    <div>
      <h1 className="text-2xl font-semibold mb-4">POS</h1>

      {err && <ErrorText>{err}</ErrorText>}

      <div className="grid grid-cols-3 gap-6">
        <div className="col-span-2 bg-white rounded shadow p-4">
          <h2 className="font-medium mb-2">Menu</h2>
          {menu.isLoading && <p className="text-sm text-slate-500">Loading menu…</p>}
          {menu.data?.length === 0 && (
            <p className="text-sm text-slate-500">
              No menu items yet. Add some on the Menu page.
            </p>
          )}
          <div className="grid grid-cols-2 gap-2">
            {menu.data?.map((m) => (
              <button key={m.id} onClick={() => add(m)}
                className="text-left border rounded p-3 hover:bg-slate-50">
                <div className="font-medium">{m.name}</div>
                <div className="text-sm text-slate-500">{m.price}</div>
              </button>
            ))}
          </div>
        </div>

        <div className="bg-white rounded shadow p-4">
          <h2 className="font-medium mb-2">Current order</h2>
          <input placeholder="Table number (optional)" value={tableNumber}
            onChange={(e) => setTableNumber(e.target.value)}
            className="w-full border rounded px-2 py-1 text-sm mb-2" />
          {cart.length === 0 && (
            <p className="text-sm text-slate-500">Cart is empty.</p>
          )}
          {cart.map((l) => (
            <div key={l.menu_item_id} className="flex items-center justify-between text-sm py-1 gap-2">
              <span className="flex-1">{l.name}</span>
              <div className="flex items-center gap-1">
                <button onClick={() => changeQty(l.menu_item_id, -1)}
                  className="px-2 rounded border text-slate-600 hover:bg-slate-50">−</button>
                <span className="w-6 text-center">{l.quantity}</span>
                <button onClick={() => changeQty(l.menu_item_id, 1)}
                  className="px-2 rounded border text-slate-600 hover:bg-slate-50">+</button>
              </div>
              <span className="w-16 text-right text-slate-600">
                {(Number(l.price) * l.quantity).toFixed(2)}
              </span>
            </div>
          ))}
          {cart.length > 0 && (
            <div className="border-t mt-2 pt-2 flex justify-between text-sm font-medium">
              <span>Total</span>
              <span>
                {cart
                  .reduce((sum, l) => sum + Number(l.price) * l.quantity, 0)
                  .toFixed(2)}
              </span>
            </div>
          )}
          <Button onClick={submit} disabled={busy} className="mt-3 w-full">
            {createOrder.isPending ? "Creating…" : "Create order"}
          </Button>
        </div>
      </div>

      <h2 className="text-xl font-semibold mt-8 mb-2">Orders</h2>
      <table className="w-full bg-white rounded shadow text-sm">
        <thead className="bg-slate-100 text-left">
          <tr>
            <th className="p-3">ID</th>
            <th className="p-3">Type</th>
            <th className="p-3">Status</th>
            <th className="p-3">Total</th>
            <th className="p-3">Actions</th>
          </tr>
        </thead>
        <tbody>
          {orders.isLoading && (
            <tr><td className="p-3 text-slate-500" colSpan={5}>Loading orders…</td></tr>
          )}
          {orders.data?.length === 0 && (
            <tr><td className="p-3 text-slate-500" colSpan={5}>No orders yet.</td></tr>
          )}
          {orders.data?.map((o) => (
            <tr key={o.id} className="border-t">
              <td className="p-3 font-mono text-xs">{o.id.slice(0, 8)}</td>
              <td className="p-3">{o.order_type}</td>
              <td className="p-3">
                <span className={
                  o.status === "paid" ? "text-green-700" :
                  o.status === "voided" ? "text-red-600" :
                  o.status === "confirmed" ? "text-blue-700" : "text-slate-700"
                }>{o.status}</span>
              </td>
              <td className="p-3">{o.total}</td>
              <td className="p-3">
                <div className="flex gap-2">
                  {o.status === "open" && (
                    <Button onClick={() => confirm.mutate(o.id)} disabled={busy}>
                      {confirm.isPending ? "…" : "Confirm"}
                    </Button>
                  )}
                  {o.status === "confirmed" && (
                    <Button onClick={() => pay.mutate({ id: o.id, amount: o.total })}
                      disabled={busy}>
                      {pay.isPending ? "…" : "Pay cash"}
                    </Button>
                  )}
                  {o.status !== "paid" && o.status !== "voided" && (
                    <Button onClick={() => voidOrder.mutate(o.id)} disabled={busy}
                      className="!bg-red-600 hover:!bg-red-500">
                      Void
                    </Button>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}