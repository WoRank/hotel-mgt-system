import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, apiErrorMessage } from "../../lib/api";
import type { Guest } from "../../types/api";
import { Button, ErrorText, Input, Label } from "../../components/ui";

const PROPERTY_ID = "00000000-0000-0000-0000-000000000001";

export function GuestsPage() {
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [error, setError] = useState<string | null>(null);

  const { data } = useQuery({
    queryKey: ["guests"],
    queryFn: async () => (await api.get<Guest[]>("/api/v1/guests")).data,
  });

  const create = useMutation({
    mutationFn: async () =>
      (await api.post("/api/v1/guests", {
        property_id: PROPERTY_ID,
        full_name: name,
        email: email || null,
        phone: phone || null,
      })).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["guests"] });
      setName(""); setEmail(""); setPhone("");
    },
    onError: (e) => setError(apiErrorMessage(e)),
  });

  return (
    <div>
      <h1 className="text-2xl font-semibold mb-4">Guests</h1>
      <div className="grid grid-cols-3 gap-4 mb-6">
        <div><Label>Full name</Label><Input value={name} onChange={(e) => setName(e.target.value)} /></div>
        <div><Label>Email</Label><Input value={email} onChange={(e) => setEmail(e.target.value)} /></div>
        <div><Label>Phone</Label><Input value={phone} onChange={(e) => setPhone(e.target.value)} /></div>
      </div>
      {error && <ErrorText>{error}</ErrorText>}
      <Button onClick={() => create.mutate()} disabled={!name || create.isPending}>
        {create.isPending ? "Saving…" : "Add guest"}
      </Button>

      <table className="w-full bg-white rounded shadow text-sm mt-6">
        <thead className="bg-slate-100 text-left">
          <tr>
            <th className="p-3">Name</th>
            <th className="p-3">Email</th>
            <th className="p-3">Phone</th>
          </tr>
        </thead>
        <tbody>
          {data?.map((g) => (
            <tr key={g.id} className="border-t">
              <td className="p-3">{g.full_name}</td>
              <td className="p-3">{g.email ?? "—"}</td>
              <td className="p-3">{g.phone ?? "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}