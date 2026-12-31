import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { api, apiErrorMessage } from "../../lib/api";
import type { MenuCategory, MenuItem, Recipe, StockItem } from "../../types/api";
import { Button, ErrorText, Input, Label } from "../../components/ui";

type RecipeLineIn = { stock_item_id: string; quantity: string };

export function MenuPage({
  outletId,
  propertyId,
}: {
  outletId: string;
  propertyId: string;
}) {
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

  const recipes = useQuery({
    queryKey: ["recipes"],
    queryFn: async () =>
      (await api.get<Recipe[]>("/api/v1/inventory/recipes")).data,
  });

  const recipeByMenuItem = useMemo(() => {
    const m = new Map<string, Recipe>();
    recipes.data?.forEach((r) => {
      if (r.is_active) m.set(r.menu_item_id, r);
    });
    return m;
  }, [recipes.data]);

  const stockItems = useQuery({
    queryKey: ["stock-items", "for-recipes", propertyId],
    queryFn: async () =>
      (await api.get<StockItem[]>("/api/v1/inventory/stock-items", {
        params: { property_id: propertyId },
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

  const [form, setForm] = useState({ name: "", price: "", category_id: "" });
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

  // ---- Recipe editor state ----
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
  const [recipeLines, setRecipeLines] = useState<RecipeLineIn[]>([]);

  function openRecipe(item: MenuItem) {
    setEditingItem(item);
    const existing = recipeByMenuItem.get(item.id);
    setRecipeLines(
      existing?.lines.map((l) => ({ stock_item_id: l.stock_item_id, quantity: l.quantity })) ?? []
    );
  }

  function addRecipeLine() {
    setRecipeLines((ls) => [...ls, { stock_item_id: "", quantity: "1" }]);
  }
  function setRecipeLine(i: number, patch: Partial<RecipeLineIn>) {
    setRecipeLines((ls) => ls.map((l, idx) => (idx === i ? { ...l, ...patch } : l)));
  }
  function removeRecipeLine(i: number) {
    setRecipeLines((ls) => ls.filter((_, idx) => idx !== i));
  }

  const saveRecipe = useMutation({
    mutationFn: async () =>
      (await api.post<Recipe>("/api/v1/inventory/recipes", {
        menu_item_id: editingItem!.id,
        is_active: true,
        lines: recipeLines.map((l) => ({
          stock_item_id: l.stock_item_id,
          quantity: l.quantity,
        })),
      })).data,
    onSuccess: () => {
      setEditingItem(null);
      setRecipeLines([]);
      setErr("");
      qc.invalidateQueries({ queryKey: ["recipes"] });
    },
    onError: (e) => setErr(apiErrorMessage(e)),
  });

  const busy = createCategory.isPending || createItem.isPending || saveRecipe.isPending;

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

      {editingItem && (
        <div className="bg-yellow-50 border border-yellow-300 rounded shadow p-4 mb-6">
          <div className="flex justify-between items-center mb-2">
            <h2 className="font-medium">Recipe for “{editingItem.name}”</h2>
            <button onClick={() => setEditingItem(null)}
              className="text-sm text-slate-600 hover:underline">Close</button>
          </div>
          {recipeLines.length === 0 && (
            <p className="text-sm text-slate-500 mb-2">
              No ingredients yet. Add stock items and quantities.
            </p>
          )}
          {recipeLines.map((l, i) => (
            <div key={i} className="grid grid-cols-3 gap-2 mb-2 items-center">
              <select className="border rounded px-2 py-1 text-sm"
                value={l.stock_item_id}
                onChange={(e) => setRecipeLine(i, { stock_item_id: e.target.value })}>
                <option value="">Ingredient…</option>
                {stockItems.data?.map((it) => (
                  <option key={it.id} value={it.id}>{it.name} ({it.unit})</option>
                ))}
              </select>
              <input type="number" step="0.001" placeholder="Qty"
                value={l.quantity}
                onChange={(e) => setRecipeLine(i, { quantity: e.target.value })}
                className="border rounded px-2 py-1 text-sm" />
              <button onClick={() => removeRecipeLine(i)}
                className="text-sm text-red-600 hover:underline text-left">Remove</button>
            </div>
          ))}
          <div className="flex gap-2 mt-2">
            <Button onClick={addRecipeLine}>+ Add ingredient</Button>
            <Button onClick={() => saveRecipe.mutate()}
              disabled={recipeLines.length === 0 || busy}>
              {saveRecipe.isPending ? "Saving…" : "Save recipe"}
            </Button>
          </div>
        </div>
      )}

      <table className="w-full bg-white rounded shadow text-sm">
        <thead className="bg-slate-100 text-left">
          <tr>
            <th className="p-3">Name</th>
            <th className="p-3">Price</th>
            <th className="p-3">Category</th>
            <th className="p-3">Recipe</th>
            <th className="p-3">Active</th>
            <th className="p-3" />
          </tr>
        </thead>
        <tbody>
          {items.isLoading && (
            <tr><td className="p-3 text-slate-500" colSpan={6}>Loading menu…</td></tr>
          )}
          {items.data?.length === 0 && (
            <tr><td className="p-3 text-slate-500" colSpan={6}>No menu items yet.</td></tr>
          )}
          {items.data?.map((m) => {
            const recipe = recipeByMenuItem.get(m.id);
            return (
              <tr key={m.id} className="border-t">
                <td className="p-3">{m.name}</td>
                <td className="p-3">{m.price}</td>
                <td className="p-3">
                  {categories.data?.find((c) => c.id === m.category_id)?.name ?? "—"}
                </td>
                <td className="p-3">
                  {recipe ? `${recipe.lines.length} ingredient${recipe.lines.length === 1 ? "" : "s"}` : "—"}
                </td>
                <td className="p-3">{m.is_active ? "yes" : "no"}</td>
                <td className="p-3">
                  <Button onClick={() => openRecipe(m)}>Recipe</Button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}