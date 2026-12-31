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
    onSuccess: () => qc.invalidateQueries({ queryKey: ["pos-orders", outletId] }),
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

  function submit() {
    if (cart.length === 0) return setErr("Cart is empty");
    createOrder.mutate({
      outlet_id: outletId,
      order_type: tableNumber ? "dine_in" : "takeaway",
      table_number: tableNumber || null,
      lines: cart.map((l) => ({ menu_item_id: l.menu_item_id, quantity: String(l.quantity) })),
    });
  }

  return (
    <div>
      <h1 className="text-2xl font-semibold mb-4">POS</h1>
      <div className="grid grid-cols-3 gap-6">
        <div className="col-span-2 bg-white rounded shadow p-4">
          <h2 className="font-medium mb-2">Menu</h2>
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
          {cart.map((l) => (
            <div key={l.menu_item_id} className="flex justify-between text-sm py-1">
              <span>{l.name} × {l.quantity}</span>
            </div>
          ))}
          {err && <ErrorText>{err}</ErrorText>}
          <Button onClick={submit} disabled={createOrder.isPending} className="mt-3 w-full">
            Create order
          </Button>
        </div>
      </div>

      <h2 className="text-xl font-semibold mt-8 mb-2">Orders</h2>
      <table className="w-full bg-white rounded shadow text-sm">
        <thead className="bg-slate-100 text-left">
          <tr><th className="p-3">ID</th><th className="p-3">Type</th><th className="p-3">Status</th><th className="p-3">Total</th><th className="p-3" /></tr>
        </thead>
        <tbody>
          {orders.data?.map((o) => (
            <tr key={o.id} className="border-t">
              <td className="p-3 font-mono text-xs">{o.id.slice(0, 8)}</td>
              <td className="p-3">{o.order_type}</td>
              <td className="p-3">{o.status}</td>
              <td className="p-3">{o.total}</td>
              <td className="p-3">
                {o.status === "open" && (
                  <Button onClick={() => confirm.mutate(o.id)} disabled={confirm.isPending}>
                    Confirm
                  </Button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}