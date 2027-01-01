import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api, apiErrorMessage } from "../../lib/api";
import type { StockItem } from "../../types/api";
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
} from "../../components/ui";

export function BarItemsPage({ propertyId }: { propertyId: string }) {
  const qc = useQueryClient();
  const [err, setErr] = useState("");
  const [editing, setEditing] = useState<StockItem | null>(null);

  const [form, setForm] = useState({
    name: "",
    unit: "bottle",
    reorder_level: "5",
    is_bar_item: true,
    bottle_size_ml: "750",
    pour_size_ml: "30",
    shelf_life_days: "90",
  });

  const items = useQuery({
    queryKey: ["stock-items", propertyId, "bar"],
    queryFn: async () =>
      (await api.get<StockItem[]>("/api/v1/inventory/stock-items", {
        params: { property_id: propertyId },
      })).data,
  });

  const barItems = (items.data ?? []).filter((i) => i.is_bar_item);

  function resetForm() {
    setEditing(null);
    setForm({
      name: "",
      unit: "bottle",
      reorder_level: "5",
      is_bar_item: true,
      bottle_size_ml: "750",
      pour_size_ml: "30",
      shelf_life_days: "90",
    });
  }

  function startEdit(item: StockItem) {
    setEditing(item);
    setForm({
      name: item.name,
      unit: item.unit,
      reorder_level: item.reorder_level,
      is_bar_item: item.is_bar_item,
      bottle_size_ml: item.bottle_size_ml ? String(item.bottle_size_ml) : "",
      pour_size_ml: item.pour_size_ml ? String(item.pour_size_ml) : "",
      shelf_life_days: item.shelf_life_days ? String(item.shelf_life_days) : "",
    });
  }

  const createItem = useMutation({
    mutationFn: async () =>
      (await api.post<StockItem>("/api/v1/inventory/stock-items", {
        property_id: propertyId,
        name: form.name,
        unit: form.unit,
        reorder_level: form.reorder_level,
        is_active: true,
        is_bar_item: form.is_bar_item,
        bottle_size_ml: form.bottle_size_ml ? Number(form.bottle_size_ml) : null,
        pour_size_ml: form.pour_size_ml ? Number(form.pour_size_ml) : null,
        shelf_life_days: form.shelf_life_days ? Number(form.shelf_life_days) : null,
      })).data,
    onSuccess: () => {
      setErr("");
      resetForm();
      qc.invalidateQueries({ queryKey: ["stock-items", propertyId, "bar"] });
      qc.invalidateQueries({ queryKey: ["stock-items", propertyId] });
    },
    onError: (e) => setErr(apiErrorMessage(e)),
  });

  const updateItem = useMutation({
    mutationFn: async () =>
      (await api.patch<StockItem>(`/api/v1/inventory/stock-items/${editing!.id}`, {
        name: form.name,
        unit: form.unit,
        reorder_level: form.reorder_level,
        is_bar_item: form.is_bar_item,
        bottle_size_ml: form.bottle_size_ml ? Number(form.bottle_size_ml) : null,
        pour_size_ml: form.pour_size_ml ? Number(form.pour_size_ml) : null,
        shelf_life_days: form.shelf_life_days ? Number(form.shelf_life_days) : null,
      })).data,
    onSuccess: () => {
      setErr("");
      resetForm();
      qc.invalidateQueries({ queryKey: ["stock-items", propertyId, "bar"] });
      qc.invalidateQueries({ queryKey: ["stock-items", propertyId] });
    },
    onError: (e) => setErr(apiErrorMessage(e)),
  });

  const deactivate = useMutation({
    mutationFn: async (id: string) =>
      (await api.delete(`/api/v1/inventory/stock-items/${id}`)).data,
    onSuccess: () => {
      setErr("");
      qc.invalidateQueries({ queryKey: ["stock-items", propertyId, "bar"] });
      qc.invalidateQueries({ queryKey: ["stock-items", propertyId] });
    },
    onError: (e) => setErr(apiErrorMessage(e)),
  });

  const busy =
    createItem.isPending || updateItem.isPending || deactivate.isPending;

  function submit() {
    if (!form.name || !form.bottle_size_ml || !form.pour_size_ml) {
      setErr("Name, bottle size and pour size are required");
      return;
    }
    editing ? updateItem.mutate() : createItem.mutate();
  }

  return (
    <div>
      <PageHeader
        title="Bar items"
        subtitle="Configure bottle sizes, pour sizes and shelf life"
      />
      {err && <ErrorText>{err}</ErrorText>}

      <Card className="mb-4">
        <CardHeader title={editing ? `Edit ${editing.name}` : "Add bar item"} />
        <CardBody>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <Label>Name</Label>
              <Input
                placeholder="e.g. Gin 750ml"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </div>
            <div>
              <Label>Unit</Label>
              <Input
                value={form.unit}
                onChange={(e) => setForm({ ...form, unit: e.target.value })}
              />
            </div>
            <div>
              <Label>Bottle size (ml)</Label>
              <Input
                type="number"
                value={form.bottle_size_ml}
                onChange={(e) =>
                  setForm({ ...form, bottle_size_ml: e.target.value })
                }
              />
            </div>
            <div>
              <Label>Pour size (ml)</Label>
              <Input
                type="number"
                value={form.pour_size_ml}
                onChange={(e) =>
                  setForm({ ...form, pour_size_ml: e.target.value })
                }
              />
            </div>
            <div>
              <Label>Shelf life after opening (days)</Label>
              <Input
                type="number"
                value={form.shelf_life_days}
                onChange={(e) =>
                  setForm({ ...form, shelf_life_days: e.target.value })
                }
              />
            </div>
            <div>
              <Label>Reorder level</Label>
              <Input
                type="number"
                value={form.reorder_level}
                onChange={(e) =>
                  setForm({ ...form, reorder_level: e.target.value })
                }
              />
            </div>
          </div>
          <div className="mt-3 flex gap-2">
            <Button onClick={submit} disabled={busy}>
              {createItem.isPending || updateItem.isPending
                ? "Saving…"
                : editing
                ? "Save"
                : "Add bar item"}
            </Button>
            {editing && (
              <Button variant="secondary" onClick={resetForm}>
                Cancel
              </Button>
            )}
          </div>
        </CardBody>
      </Card>

      <div className="table-wrapper">
        <table className="table">
          <thead>
            <tr>
              <th>Name</th>
              <th className="hide-sm">Unit</th>
              <th>Bottle</th>
              <th>Pour</th>
              <th className="hide-sm">Shelf life</th>
              <th className="hide-sm">Reorder</th>
              <th>Active</th>
              <th className="text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {items.isLoading && (
              <tr>
                <td colSpan={8} className="text-center text-slate-400">
                  Loading…
                </td>
              </tr>
            )}
            {barItems.length === 0 && !items.isLoading && (
              <tr>
                <td colSpan={8} className="text-center text-slate-400">
                  No bar items yet — add one above.
                </td>
              </tr>
            )}
            {barItems.map((i) => (
              <tr key={i.id}>
                <td className="font-medium text-slate-900">{i.name}</td>
                <td className="hide-sm">{i.unit}</td>
                <td>{i.bottle_size_ml ? `${i.bottle_size_ml} ml` : "—"}</td>
                <td>{i.pour_size_ml ? `${i.pour_size_ml} ml` : "—"}</td>
                <td className="hide-sm">
                  {i.shelf_life_days ? `${i.shelf_life_days} d` : "—"}
                </td>
                <td className="hide-sm">{i.reorder_level}</td>
                <td>
                  <Badge tone={i.is_active ? "success" : "neutral"}>
                    {i.is_active ? "yes" : "no"}
                  </Badge>
                </td>
                <td>
                  <div className="flex justify-end gap-2">
                    <Button size="sm" variant="ghost" onClick={() => startEdit(i)}>
                      Edit
                    </Button>
                    {i.is_active && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          if (confirm(`Deactivate ${i.name}?`)) deactivate.mutate(i.id);
                        }}
                        className="!text-red-600 hover:!bg-red-50"
                      >
                        Deactivate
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