import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { api, apiErrorMessage } from "../../lib/api";
import type {
  CashierShift,
  MenuItem,
  OrderCreate,
  PosOrder,
  Recipe,
  StockBalance,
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

type CartLine = {
  menu_item_id: string;
  quantity: number;
  name: string;
  price: string;
};

function statusTone(
  s: string
): "neutral" | "success" | "warning" | "danger" | "info" {
  if (s === "paid") return "success";
  if (s === "confirmed") return "info";
  if (s === "voided") return "danger";
  return "neutral";
}

export function PosPage({
  outletId,
  storeId,
}: {
  outletId: string;
  storeId: string;
}) {
  const qc = useQueryClient();
  const [cart, setCart] = useState<CartLine[]>([]);
  const [tableNumber, setTableNumber] = useState("");
  const [err, setErr] = useState("");

  const currentShift = useQuery({
    queryKey: ["shift-current", outletId],
    queryFn: async () =>
      (
        await api.get<CashierShift | null>("/api/v1/shifts/current", {
          params: { outlet_id: outletId },
        })
      ).data,
    retry: false,
  });
  const hasOpenShift = !!currentShift.data;

  const menu = useQuery({
    queryKey: ["menu-items", outletId],
    queryFn: async () =>
      (
        await api.get<MenuItem[]>("/api/v1/pos/menu-items", {
          params: { outlet_id: outletId },
        })
      ).data,
  });

  const recipes = useQuery({
    queryKey: ["recipes"],
    queryFn: async () =>
      (await api.get<Recipe[]>("/api/v1/inventory/recipes")).data,
  });

  const balances = useQuery({
    queryKey: ["stock-balances", storeId],
    queryFn: async () =>
      (
        await api.get<StockBalance[]>("/api/v1/inventory/balances", {
          params: { store_id: storeId },
        })
      ).data,
  });

  const orders = useQuery({
    queryKey: ["pos-orders", outletId],
    queryFn: async () =>
      (
        await api.get<PosOrder[]>("/api/v1/pos/orders", {
          params: { outlet_id: outletId },
        })
      ).data,
  });

  const recipeByItem = useMemo(() => {
    const m = new Map<string, Recipe>();
    recipes.data?.forEach((r) => {
      if (r.is_active) m.set(r.menu_item_id, r);
    });
    return m;
  }, [recipes.data]);

  const balanceByStock = useMemo(() => {
    const m = new Map<string, number>();
    balances.data?.forEach((b) => m.set(b.stock_item_id, Number(b.quantity)));
    return m;
  }, [balances.data]);

  const portionsFor = (itemId: string): number | null => {
    const recipe = recipeByItem.get(itemId);
    if (!recipe || recipe.lines.length === 0) return null;
    let min = Infinity;
    for (const line of recipe.lines) {
      const qty = Number(line.quantity);
      if (qty <= 0) continue;
      const bal = balanceByStock.get(line.stock_item_id) ?? 0;
      const portions = Math.floor(bal / qty);
      if (portions < min) min = portions;
    }
    return min === Infinity ? null : min;
  };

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
      qc.invalidateQueries({ queryKey: ["stock-balances", storeId] });
    },
    onError: (e) => setErr(apiErrorMessage(e)),
  });

  const pay = useMutation({
    mutationFn: async ({
      id,
      method,
      amount,
      reference,
    }: {
      id: string;
      method: string;
      amount: string;
      reference?: string | null;
    }) =>
      (
        await api.post<PosOrder>(`/api/v1/pos/orders/${id}/payments`, {
          method,
          amount,
          reference: reference || null,
        })
      ).data,
    onSuccess: () => {
      setErr("");
      qc.invalidateQueries({ queryKey: ["pos-orders", outletId] });
    },
    onError: (e) => setErr(apiErrorMessage(e)),
  });

  const voidOrder = useMutation({
    mutationFn: async (id: string) =>
      (
        await api.post<PosOrder>(`/api/v1/pos/orders/${id}/void`, null, {
          params: { reason: "void from UI" },
        })
      ).data,
    onSuccess: () => {
      setErr("");
      qc.invalidateQueries({ queryKey: ["pos-orders", outletId] });
    },
    onError: (e) => setErr(apiErrorMessage(e)),
  });

  function add(item: MenuItem) {
    if (!hasOpenShift) {
      setErr("Open a shift before taking orders.");
      return;
    }
    const portions = portionsFor(item.id);
    if (portions !== null && portions <= 0) {
      setErr(`${item.name} is out of stock`);
      return;
    }
    setErr("");
    setCart((c) => {
      const existing = c.find((l) => l.menu_item_id === item.id);
      if (existing) {
        const nextQty = existing.quantity + 1;
        if (portions !== null && nextQty > portions) {
          setErr(
            `Only ${portions} portion${portions === 1 ? "" : "s"} available`
          );
          return c;
        }
        return c.map((l) =>
          l.menu_item_id === item.id ? { ...l, quantity: nextQty } : l
        );
      }
      return [
        ...c,
        {
          menu_item_id: item.id,
          quantity: 1,
          name: item.name,
          price: item.price,
        },
      ];
    });
  }

  function changeQty(menuItemId: string, delta: number) {
    setCart((c) =>
      c
        .map((l) =>
          l.menu_item_id === menuItemId
            ? { ...l, quantity: l.quantity + delta }
            : l
        )
        .filter((l) => l.quantity > 0)
    );
  }

  function submit() {
    if (!hasOpenShift) {
      setErr("Open a shift before creating orders.");
      return;
    }
    if (cart.length === 0) {
      setErr("Cart is empty");
      return;
    }
    createOrder.mutate({
      outlet_id: outletId,
      order_type: tableNumber ? "dine_in" : "takeaway",
      table_number: tableNumber || null,
      lines: cart.map((l) => ({
        menu_item_id: l.menu_item_id,
        quantity: String(l.quantity),
      })),
    });
  }

  const busy =
    createOrder.isPending ||
    confirm.isPending ||
    pay.isPending ||
    voidOrder.isPending;

  return (
    <div>
      <PageHeader title="POS" subtitle="Take orders and process payments" />

      {currentShift.data === null && (
        <div className="mb-4 flex flex-col gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <strong>No open shift.</strong> Open a shift before taking POS
            transactions.
          </div>
          <Link to="/shifts">
            <Button size="sm" variant="secondary">
              Go to shifts
            </Button>
          </Link>
        </div>
      )}
      {currentShift.data && (
        <div className="mb-4 flex flex-wrap items-center gap-2 text-sm text-slate-600">
          <Badge tone="success">shift open</Badge>
          <span>
            Opened{" "}
            {new Date(currentShift.data.opened_at).toLocaleTimeString()} · float{" "}
            {currentShift.data.opening_float}
          </span>
          <Link to="/shifts" className="text-brand-600 hover:underline">
            Manage
          </Link>
        </div>
      )}

      {err && <ErrorText>{err}</ErrorText>}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Menu" />
          <CardBody>
            {menu.isLoading && (
              <p className="text-sm text-slate-400">Loading menu…</p>
            )}
            {menu.data?.length === 0 && (
              <p className="text-sm text-slate-400">No menu items yet.</p>
            )}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {menu.data?.map((m) => {
                const portions = portionsFor(m.id);
                const out = portions !== null && portions <= 0;
                const low = portions !== null && portions > 0 && portions <= 2;
                const noRecipe = portions === null;
                const disabled = out || !hasOpenShift;
                return (
                  <button
                    key={m.id}
                    onClick={() => add(m)}
                    disabled={disabled}
                    className={`rounded-lg border p-3 text-left transition ${
                      disabled
                        ? "cursor-not-allowed border-slate-200 bg-slate-50 opacity-60"
                        : "border-slate-200 hover:border-brand-300 hover:bg-brand-50/40"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="font-medium text-slate-900">
                        {m.name}
                      </div>
                      {noRecipe ? (
                        <Badge tone="neutral">no recipe</Badge>
                      ) : out ? (
                        <Badge tone="danger">out</Badge>
                      ) : low ? (
                        <Badge tone="warning">{portions} left</Badge>
                      ) : (
                        <Badge tone="success">{portions} left</Badge>
                      )}
                    </div>
                    <div className="mt-1 text-sm text-slate-500">{m.price}</div>
                  </button>
                );
              })}
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Current order" />
          <CardBody>
            <Label htmlFor="table">Table (optional)</Label>
            <Input
              id="table"
              value={tableNumber}
              onChange={(e) => setTableNumber(e.target.value)}
              placeholder="e.g. 12"
              className="mb-3"
            />
            {cart.length === 0 && (
              <p className="text-sm text-slate-400">Cart is empty.</p>
            )}
            {cart.map((l) => (
              <div
                key={l.menu_item_id}
                className="flex items-center justify-between py-1 text-sm"
              >
                <span className="flex-1">{l.name}</span>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => changeQty(l.menu_item_id, -1)}
                    className="rounded border px-2 text-slate-600 hover:bg-slate-50"
                  >
                    −
                  </button>
                  <span className="w-6 text-center">{l.quantity}</span>
                  <button
                    onClick={() => changeQty(l.menu_item_id, 1)}
                    className="rounded border px-2 text-slate-600 hover:bg-slate-50"
                  >
                    +
                  </button>
                </div>
                <span className="w-16 text-right text-slate-600">
                  {(Number(l.price) * l.quantity).toFixed(2)}
                </span>
              </div>
            ))}
            {cart.length > 0 && (
              <div className="mt-2 flex justify-between border-t pt-2 text-sm font-medium">
                <span>Total</span>
                <span>
                  {cart
                    .reduce((s, l) => s + Number(l.price) * l.quantity, 0)
                    .toFixed(2)}
                </span>
              </div>
            )}
            <Button
              onClick={submit}
              disabled={busy || !hasOpenShift}
              className="mt-3 w-full"
            >
              {createOrder.isPending ? "Creating…" : "Create order"}
            </Button>
          </CardBody>
        </Card>
      </div>

      <h2 className="mb-2 mt-8 text-lg font-semibold text-slate-900">Orders</h2>
      <div className="table-wrapper">
        <table className="table">
          <thead>
            <tr>
              <th>ID</th>
              <th>Type</th>
              <th>Status</th>
              <th className="text-right">Total</th>
              <th className="text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {orders.data?.length === 0 && (
              <tr>
                <td colSpan={5} className="text-center text-slate-400">
                  No orders yet.
                </td>
              </tr>
            )}
            {orders.data?.map((o) => (
              <tr key={o.id}>
                <td className="font-mono text-xs">{o.id.slice(0, 8)}</td>
                <td>{o.order_type}</td>
                <td>
                  <Badge tone={statusTone(o.status)}>{o.status}</Badge>
                </td>
                <td className="text-right tabular-nums">{o.total}</td>
                <td>
                  <div className="flex flex-wrap justify-end gap-2">
                    {o.status === "open" && (
                      <Button
                        size="sm"
                        onClick={() => confirm.mutate(o.id)}
                        disabled={busy || !hasOpenShift}
                      >
                        Confirm
                      </Button>
                    )}
                    {o.status === "confirmed" && hasOpenShift && (
                      <PaymentButtons order={o} onPay={pay.mutate} busy={busy} />
                    )}
                    {o.status !== "paid" && o.status !== "voided" && (
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => voidOrder.mutate(o.id)}
                        disabled={busy}
                      >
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
    </div>
  );
}

function PaymentButtons({
  order,
  onPay,
  busy,
}: {
  order: PosOrder;
  onPay: (args: {
    id: string;
    method: string;
    amount: string;
    reference?: string | null;
  }) => void;
  busy: boolean;
}) {
  const [method, setMethod] = useState<"cash" | "card" | "mobile_money">(
    "cash"
  );
  const [reference, setReference] = useState("");
  const [open, setOpen] = useState(false);
  const needsRef = method !== "cash";

  if (!open) {
    return (
      <Button size="sm" onClick={() => setOpen(true)} disabled={busy}>
        Pay
      </Button>
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      <Select
        value={method}
        onChange={(e) => setMethod(e.target.value as any)}
        className="w-32"
      >
        <option value="cash">Cash</option>
        <option value="card">Card</option>
        <option value="mobile_money">Mobile Money</option>
      </Select>
      {needsRef && (
        <Input
          placeholder={method === "card" ? "Auth code" : "Txn code"}
          value={reference}
          onChange={(e) => setReference(e.target.value)}
          className="w-40"
        />
      )}
      <Button
        size="sm"
        onClick={() =>
          onPay({
            id: order.id,
            method,
            amount: order.total,
            reference: reference || null,
          })
        }
        disabled={busy || (needsRef && !reference)}
      >
        Confirm pay
      </Button>
      <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>
        Cancel
      </Button>
    </div>
  );
}
