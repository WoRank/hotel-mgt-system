import { createContext, useContext, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "./api";

type Outlet = { id: string; name: string; property_id: string };
type Store = { id: string; name: string; property_id: string };
type Property = { id: string; name: string };

type Ctx = {
  propertyId: string | null;
  outletId: string | null;
  storeId: string | null;
  setPropertyId: (id: string) => void;
  setOutletId: (id: string) => void;
  setStoreId: (id: string) => void;
  properties: Property[];
  outlets: Outlet[];
  stores: Store[];
};

const OrgContext = createContext<Ctx | null>(null);

export function OrgProvider({ children }: { children: React.ReactNode }) {
  const [propertyId, setPropertyId] = useState<string | null>(null);
  const [outletId, setOutletId] = useState<string | null>(null);
  const [storeId, setStoreId] = useState<string | null>(null);

  const properties = useQuery({
    queryKey: ["properties"],
    queryFn: async () => (await api.get<Property[]>("/api/v1/properties")).data,
  });

  const outlets = useQuery({
    queryKey: ["outlets", propertyId],
    enabled: !!propertyId,
    queryFn: async () =>
      (await api.get<Outlet[]>("/api/v1/properties/outlets", {
        params: { property_id: propertyId },
      })).data,
  });

  const stores = useQuery({
    queryKey: ["stores", propertyId],
    enabled: !!propertyId,
    queryFn: async () =>
      (await api.get<Store[]>("/api/v1/properties/stores", {
        params: { property_id: propertyId },
      })).data,
  });

  const value = useMemo<Ctx>(() => ({
    propertyId, outletId, storeId,
    setPropertyId, setOutletId, setStoreId,
    properties: properties.data ?? [],
    outlets: outlets.data ?? [],
    stores: stores.data ?? [],
  }), [propertyId, outletId, storeId, properties.data, outlets.data, stores.data]);

  return <OrgContext.Provider value={value}>{children}</OrgContext.Provider>;
}

export function useOrg() {
  const ctx = useContext(OrgContext);
  if (!ctx) throw new Error("useOrg must be used inside OrgProvider");
  return ctx;
}