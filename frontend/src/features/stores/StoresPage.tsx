import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api, apiErrorMessage } from "../../lib/api";
import type { Store } from "../../types/api";
import { Button, ErrorText, Input, Label } from "../../components/ui";

export function StoresPage({ propertyId }: { propertyId: string }) {
  const qc = useQueryClient();
  const [err, setErr] = useState("");
  const [name, setName] = useState("");
  const [allowNeg, setAllowNeg] = useState(false);

  const stores = useQuery({
    queryKey: ["stores", propertyId],
    queryFn: async () =>
      (await api.get<Store[]>("/api/v1/stores", {
        params: { property_id: propertyId },
      })).data,
  });

  const createStore = useMutation({
    mutationFn: async () =>
      (await api.post<Store>("/api/v1/stores", {
        property_id: propertyId,
        name,
        allow_negative_stock: allowNeg,
      })).data,
    onSuccess: () => {
      setName(""); setAllowNeg(false); setErr("");
      qc.invalidateQueries({ queryKey: ["stores", propertyId] });
    },
    onError: (e) => setErr(apiErrorMessage(e)),
  });

  const togglePolicy = useMutation({
    mutationFn: async ({ id, allow }: { id: string; allow: boolean }) =>
      (await api.patch<Store>(`/api/v1/stores/${id}`, {
        allow_negative_stock: allow,
      })).data,
    onSuccess: () => {
      setErr("");
      qc.invalidateQueries({ queryKey: ["stores", propertyId] });
    },
    onError: (e) => setErr(apiErrorMessage(e)),
  });

  const renameStore = useMutation({
    mutationFn: async ({ id, newName }: { id: string; newName: string }) =>
      (await api.patch<Store>(`/api/v1/stores/${id}`, { name: newName })).data,
    onSuccess: () => {
      setErr("");
      qc.invalidateQueries({ queryKey: ["stores", propertyId] });
    },
    onError: (e) => setErr(apiErrorMessage(e)),
  });

  const busy = createStore.isPending || togglePolicy.isPending || renameStore.isPending;

  return (
    <div>
      <h1 className="text-2xl font-semibold mb-4">Stores</h1>
      {err && <ErrorText>{err}</ErrorText>}

      <div className="bg-white rounded shadow p-4 mb-6">
        <h2 className="font-medium mb-2">Add store</h2>
        <div className="grid grid-cols-3 gap-2 items-end">
          <div>
            <Label>Name</Label>
            <Input placeholder="e.g. Main Store, Kitchen, Bar"
              value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={allowNeg}
              onChange={(e) => setAllowNeg(e.target.checked)} />
            Allow negative stock
          </label>
          <div>
            <Button onClick={() => createStore.mutate()}
              disabled={!name || busy}>
              {createStore.isPending ? "Adding…" : "Add store"}
            </Button>
          </div>
        </div>
      </div>

      <table className="w-full bg-white rounded shadow text-sm">
        <thead className="bg-slate-100 text-left">
          <tr>
            <th className="p-3">Name</th>
            <th className="p-3">Allow negative stock</th>
            <th className="p-3" />
          </tr>
        </thead>
        <tbody>
          {stores.isLoading && (
            <tr><td className="p-3 text-slate-500" colSpan={3}>Loading stores…</td></tr>
          )}
          {stores.data?.length === 0 && (
            <tr><td className="p-3 text-slate-500" colSpan={3}>No stores yet.</td></tr>
          )}
          {stores.data?.map((s) => (
            <StoreRow
              key={s.id}
              store={s}
              disabled={busy}
              onToggle={() => togglePolicy.mutate({ id: s.id, allow: !s.allow_negative_stock })}
              onRename={(newName) => renameStore.mutate({ id: s.id, newName })}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function StoreRow({
  store,
  disabled,
  onToggle,
  onRename,
}: {
  store: Store;
  disabled: boolean;
  onToggle: () => void;
  onRename: (newName: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(store.name);

  return (
    <tr className="border-t">
      <td className="p-3">
        {editing ? (
          <div className="flex gap-2 items-center">
            <input value={name} onChange={(e) => setName(e.target.value)}
              className="border rounded px-2 py-1 text-sm" />
            <button onClick={() => { onRename(name); setEditing(false); }}
              disabled={!name || disabled}
              className="text-sm text-blue-600 hover:underline">Save</button>
            <button onClick={() => { setName(store.name); setEditing(false); }}
              className="text-sm text-slate-600 hover:underline">Cancel</button>
          </div>
        ) : (
          <span>{store.name}</span>
        )}
      </td>
      <td className="p-3">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={store.allow_negative_stock}
            onChange={onToggle} disabled={disabled} />
          {store.allow_negative_stock ? "yes" : "no"}
        </label>
      </td>
      <td className="p-3">
        {!editing && (
          <button onClick={() => setEditing(true)}
            className="text-sm text-slate-600 hover:underline">Rename</button>
        )}
      </td>
    </tr>
  );
}