import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api, apiErrorMessage } from "../../lib/api";
import type { MenuCategory, MenuItem } from "../../types/api";
import { Button, ErrorText, Input, Label } from "../../components/ui";

export function MenuPage({ outletId }: { outletId: string }) {
  const qc = useQueryClient();
  const [err, setErr] = useState("");

  const categories = useQuery({
    queryKey: ["menu-categories", outletId],
    queryFn: async () =>
      (await api.get<MenuCategory[]>("/api/v1/pos/menu-categories", {
        params: { outlet_id: outletId },
      })).data,
  });

  const items = useQuery({
    queryKey: ["menu-items", outletId],
    queryFn: async () =>
      (await api.get<MenuItem[]>("/api/v1/pos/menu-items", {
        params: { outlet_id: outletId },
      })).data,
  });

  const [catName, setCatName] = useState("");
  const createCategory = useMutation({
    mutationFn: async () =>
      (await api.post<MenuCategory>("/api/v1/pos/menu-categories", {
        outlet_id: outletId, name: catName, sort_order: 0,
      })).data,
    onSuccess: () => {
      setCatName(""); setErr("");
      qc.invalidateQueries({ queryKey: ["menu-categories", outletId] });
    },
    onError: (e) => setErr(apiErrorMessage(e)),
  });

  const [form, setForm] = useState({
    name: "", price: "", category_id: "",
  });
  const createItem = useMutation({
    mutationFn: async () =>
      (await api.post<MenuItem>("/api/v1/pos/menu-items", {
        outlet_id: outletId,
        category_id: form.category_id || null,
        name: form.name,
        price: form.price,
        is_active: true,
        available_for_room_service: true,
      })).data,
    onSuccess: () => {
      setForm({ name: "", price: "", category_id: "" }); setErr("");
      qc.invalidateQueries({ queryKey: ["menu-items", outletId] });
    },
    onError: (e) => setErr(apiErrorMessage(e)),
  });

  const busy = createCategory.isPending || createItem.isPending;

  return (
    <div>
      <h1 className="text-2xl font-semibold mb-4">Menu</h1>
      {err && <ErrorText>{err}</ErrorText>}

      <div className="bg-white rounded shadow p-4 mb-6">
        <h2 className="font-medium mb-2">Categories</h2>
        <div className="flex gap-2 mb-3">
          <Input placeholder="Category name" value={catName}
            onChange={(e) => setCatName(e.target.value)} />
          <Button onClick={() => createCategory.mutate()}
            disabled={!catName || busy}>Add</Button>
        </div>
        <div className="flex gap-2 flex-wrap">
          {categories.data?.length === 0 && (
            <span className="text-sm text-slate-500">No categories yet.</span>
          )}
          {categories.data?.map((c) => (
            <span key={c.id} className="px-2 py-1 rounded bg-slate-100 text-sm">{c.name}</span>
          ))}
        </div>
      </div>

      <div className="bg-white rounded shadow p-4 mb-6">
        <h2 className="font-medium mb-2">Add menu item</h2>
        <div className="grid grid-cols-3 gap-2">
          <div>
            <Label>Name</Label>
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div>
            <Label>Price</Label>
            <Input type="number" step="0.01" value={form.price}
              onChange={(e) => setForm({ ...form, price: e.target.value })} />
          </div>
          <div>
            <Label>Category</Label>
            <select className="w-full border rounded px-3 py-2 text-sm"
              value={form.category_id}
              onChange={(e) => setForm({ ...form, category_id: e.target.value })}>
              <option value="">— none —</option>
              {categories.data?.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>
        </div>
        <Button className="mt-3" onClick={() => createItem.mutate()}
          disabled={!form.name || !form.price || busy}>Add item</Button>
      </div>

      <table className="w-full bg-white rounded shadow text-sm">
        <thead className="bg-slate-100 text-left">
          <tr>
            <th className="p-3">Name</th>
            <th className="p-3">Price</th>
            <th className="p-3">Category</th>
            <th className="p-3">Active</th>
          </tr>
        </thead>
        <tbody>
          {items.isLoading && (
            <tr><td className="p-3 text-slate-500" colSpan={4}>Loading menu…</td></tr>
          )}
          {items.data?.length === 0 && (
            <tr><td className="p-3 text-slate-500" colSpan={4}>No menu items yet.</td></tr>
          )}
          {items.data?.map((m) => (
            <tr key={m.id} className="border-t">
              <td className="p-3">{m.name}</td>
              <td className="p-3">{m.price}</td>
              <td className="p-3">
                {categories.data?.find((c) => c.id === m.category_id)?.name ?? "—"}
              </td>
              <td className="p-3">{m.is_active ? "yes" : "no"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}