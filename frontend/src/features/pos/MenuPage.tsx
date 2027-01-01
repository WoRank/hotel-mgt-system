import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { api, apiErrorMessage } from "../../lib/api";
import type { MenuCategory, MenuItem, Recipe, StockItem } from "../../types/api";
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

  const stockItems = useQuery({
    queryKey: ["stock-items", "for-recipes", propertyId],
    queryFn: async () =>
      (await api.get<StockItem[]>("/api/v1/inventory/stock-items", {
        params: { property_id: propertyId },
      })).data,
  });

  const recipeByMenuItem = useMemo(() => {
    const m = new Map<string, Recipe>();
    recipes.data?.forEach((r) => {
      if (r.is_active) m.set(r.menu_item_id, r);
    });
    return m;
  }, [recipes.data]);

  // ---- Categories ----
  const [catName, setCatName] = useState("");
  const createCategory = useMutation({
    mutationFn: async () =>
      (await api.post<MenuCategory>("/api/v1/pos/menu-categories", {
        outlet_id: outletId,
        name: catName,
        sort_order: 0,
      })).data,
    onSuccess: () => {
      setCatName("");
      setErr("");
      qc.invalidateQueries({ queryKey: ["menu-categories", outletId] });
    },
    onError: (e) => setErr(apiErrorMessage(e)),
  });

  // ---- Items ----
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
      setForm({ name: "", price: "", category_id: "" });
      setErr("");
      qc.invalidateQueries({ queryKey: ["menu-items", outletId] });
    },
    onError: (e) => setErr(apiErrorMessage(e)),
  });

  // ---- Recipe editor ----
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
  const [recipeLines, setRecipeLines] = useState<RecipeLineIn[]>([]);

  function openRecipe(item: MenuItem) {
    setEditingItem(item);
    const existing = recipeByMenuItem.get(item.id);
    setRecipeLines(
      existing?.lines.map((l) => ({
        stock_item_id: l.stock_item_id,
        quantity: l.quantity,
      })) ?? []
    );
  }

  function addRecipeLine() {
    setRecipeLines((ls) => [...ls, { stock_item_id: "", quantity: "1" }]);
  }
  function setRecipeLine(i: number, patch: Partial<RecipeLineIn>) {
    setRecipeLines((ls) =>
      ls.map((l, idx) => (idx === i ? { ...l, ...patch } : l))
    );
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

  const busy =
    createCategory.isPending || createItem.isPending || saveRecipe.isPending;

  return (
    <div>
      <PageHeader title="Menu" subtitle="Categories, items and recipes" />
      {err && <ErrorText>{err}</ErrorText>}

      {/* Categories */}
      <Card className="mb-4">
        <CardHeader title="Categories" />
        <CardBody>
          <div className="mb-3 flex gap-2">
            <Input
              placeholder="Category name"
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
            />
            <Button
              onClick={() => createCategory.mutate()}
              disabled={!catName || busy}
            >
              Add
            </Button>
          </div>
          <div className="flex flex-wrap gap-2">
            {categories.data?.length === 0 && (
              <span className="text-sm text-slate-400">No categories yet.</span>
            )}
            {categories.data?.map((c) => (
              <span
                key={c.id}
                className="rounded-full bg-slate-100 px-3 py-1 text-sm text-slate-700"
              >
                {c.name}
              </span>
            ))}
          </div>
        </CardBody>
      </Card>

      {/* Add item */}
      <Card className="mb-4">
        <CardHeader title="Add menu item" />
        <CardBody>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <Label>Name</Label>
              <Input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </div>
            <div>
              <Label>Price</Label>
              <Input
                type="number"
                step="0.01"
                value={form.price}
                onChange={(e) => setForm({ ...form, price: e.target.value })}
              />
            </div>
            <div>
              <Label>Category</Label>
              <Select
                value={form.category_id}
                onChange={(e) =>
                  setForm({ ...form, category_id: e.target.value })
                }
              >
                <option value="">— none —</option>
                {categories.data?.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </div>
            <div className="flex items-end">
              <Button
                onClick={() => createItem.mutate()}
                disabled={!form.name || !form.price || busy}
                className="w-full"
              >
                Add item
              </Button>
            </div>
          </div>
        </CardBody>
      </Card>

      {/* Recipe editor */}
      {editingItem && (
        <Card className="mb-4 border-brand-200">
          <CardHeader
            title={`Recipe for “${editingItem.name}”`}
            action={
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setEditingItem(null)}
              >
                Close
              </Button>
            }
          />
          <CardBody>
            {recipeLines.length === 0 && (
              <p className="mb-2 text-sm text-slate-400">
                No ingredients yet. Add stock items and quantities.
              </p>
            )}
            {recipeLines.map((l, i) => (
              <div
                key={i}
                className="mb-2 grid grid-cols-1 gap-2 sm:grid-cols-3 sm:items-center"
              >
                <Select
                  value={l.stock_item_id}
                  onChange={(e) =>
                    setRecipeLine(i, { stock_item_id: e.target.value })
                  }
                >
                  <option value="">Ingredient…</option>
                  {stockItems.data?.map((it) => (
                    <option key={it.id} value={it.id}>
                      {it.name} ({it.unit})
                    </option>
                  ))}
                </Select>
                <Input
                  type="number"
                  step="0.001"
                  placeholder="Qty"
                  value={l.quantity}
                  onChange={(e) =>
                    setRecipeLine(i, { quantity: e.target.value })
                  }
                />
                <button
                  onClick={() => removeRecipeLine(i)}
                  className="text-left text-sm text-red-600 hover:underline"
                >
                  Remove
                </button>
              </div>
            ))}
            <div className="mt-3 flex gap-2">
              <Button variant="secondary" onClick={addRecipeLine}>
                + Add ingredient
              </Button>
              <Button
                onClick={() => saveRecipe.mutate()}
                disabled={recipeLines.length === 0 || busy}
              >
                {saveRecipe.isPending ? "Saving…" : "Save recipe"}
              </Button>
            </div>
          </CardBody>
        </Card>
      )}

      {/* Items table */}
      <div className="table-wrapper">
        <table className="table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Price</th>
              <th className="hide-sm">Category</th>
              <th>Recipe</th>
              <th className="hide-sm">Active</th>
              <th className="text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {items.isLoading && (
              <tr>
                <td colSpan={6} className="text-center text-slate-400">
                  Loading menu…
                </td>
              </tr>
            )}
            {items.data?.length === 0 && (
              <tr>
                <td colSpan={6} className="text-center text-slate-400">
                  No menu items yet.
                </td>
              </tr>
            )}
            {items.data?.map((m) => {
              const recipe = recipeByMenuItem.get(m.id);
              return (
                <tr key={m.id}>
                  <td className="font-medium text-slate-900">{m.name}</td>
                  <td>{m.price}</td>
                  <td className="hide-sm">
                    {categories.data?.find((c) => c.id === m.category_id)
                      ?.name ?? "—"}
                  </td>
                  <td>
                    {recipe ? (
                      <Badge tone="success">
                        {recipe.lines.length} ingredient
                        {recipe.lines.length === 1 ? "" : "s"}
                      </Badge>
                    ) : (
                      <Badge tone="neutral">none</Badge>
                    )}
                  </td>
                  <td className="hide-sm">
                    {m.is_active ? "yes" : "no"}
                  </td>
                  <td>
                    <div className="flex justify-end">
                      <Button size="sm" onClick={() => openRecipe(m)}>
                        Recipe
                      </Button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}