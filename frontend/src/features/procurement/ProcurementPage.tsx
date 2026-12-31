import { useQuery } from "@tanstack/react-query";
import { api } from "../../lib/api";
import type { PurchaseOrder, Supplier } from "../../types/api";

export function ProcurementPage({ propertyId }: { propertyId: string }) {
  const suppliers = useQuery({
    queryKey: ["suppliers", propertyId],
    queryFn: async () =>
      (await api.get<Supplier[]>("/api/v1/procurement/suppliers", {
        params: { property_id: propertyId },
      })).data,
  });

  const orders = useQuery({
    queryKey: ["purchase-orders", propertyId],
    queryFn: async () =>
      (await api.get<PurchaseOrder[]>("/api/v1/procurement/purchase-orders", {
        params: { property_id: propertyId },
      })).data,
  });

  return (
    <div>
      <h1 className="text-2xl font-semibold mb-4">Procurement</h1>

      <h2 className="text-xl font-semibold mb-2">Suppliers</h2>
      <table className="w-full bg-white rounded shadow text-sm mb-8">
        <thead className="bg-slate-100 text-left">
          <tr><th className="p-3">Name</th><th className="p-3">Phone</th><th className="p-3">Email</th></tr>
        </thead>
        <tbody>
          {suppliers.data?.map((s) => (
            <tr key={s.id} className="border-t">
              <td className="p-3">{s.name}</td>
              <td className="p-3">{s.phone ?? "—"}</td>
              <td className="p-3">{s.email ?? "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2 className="text-xl font-semibold mb-2">Purchase orders</h2>
      <table className="w-full bg-white rounded shadow text-sm">
        <thead className="bg-slate-100 text-left">
          <tr><th className="p-3">ID</th><th className="p-3">Status</th><th className="p-3">Date</th><th className="p-3">Lines</th></tr>
        </thead>
        <tbody>
          {orders.data?.map((o) => (
            <tr key={o.id} className="border-t">
              <td className="p-3 font-mono text-xs">{o.id.slice(0, 8)}</td>
              <td className="p-3">{o.status}</td>
              <td className="p-3">{o.order_date}</td>
              <td className="p-3">{o.lines.length}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}