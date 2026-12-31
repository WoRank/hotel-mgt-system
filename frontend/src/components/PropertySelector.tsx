import { useOrg } from "../lib/context";

export function PropertySelector() {
  const { propertyId, outletId, storeId,
          setPropertyId, setOutletId, setStoreId,
          properties, outlets, stores } = useOrg();

  return (
    <div className="flex gap-2 text-sm items-center">
      <select value={propertyId ?? ""} onChange={(e) => setPropertyId(e.target.value)}
        className="border rounded px-2 py-1 text-slate-900">
        <option value="">Property…</option>
        {properties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select>

      <select value={outletId ?? ""} onChange={(e) => setOutletId(e.target.value)}
        disabled={!propertyId}
        className="border rounded px-2 py-1 text-slate-900">
        <option value="">Outlet…</option>
        {outlets.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
      </select>

      <select value={storeId ?? ""} onChange={(e) => setStoreId(e.target.value)}
        disabled={!propertyId}
        className="border rounded px-2 py-1 text-slate-900">
        <option value="">Store…</option>
        {stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
      </select>
    </div>
  );
}