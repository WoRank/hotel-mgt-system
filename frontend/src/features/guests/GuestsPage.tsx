import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api, apiErrorMessage } from "../../lib/api";
import type { Guest } from "../../types/api";
import { Button, ErrorText, Input, Label } from "../../components/ui";

export function GuestsPage({ propertyId }: { propertyId: string }) {
  const qc = useQueryClient();
  const [err, setErr] = useState("");
  const [editing, setEditing] = useState<Guest | null>(null);
  const [form, setForm] = useState({
    full_name: "",
    email: "",
    phone: "",
    id_type: "",
    id_number: "",
    nationality: "",
    date_of_birth: "",
    address: "",
    preferences: "",
  });

  const guests = useQuery({
    queryKey: ["guests", propertyId],
    queryFn: async () =>
      (await api.get<Guest[]>("/api/v1/guests", {
        params: { property_id: propertyId, include_blacklisted: true },
      })).data,
  });

  function resetForm() {
    setEditing(null);
    setForm({
      full_name: "", email: "", phone: "", id_type: "", id_number: "",
      nationality: "", date_of_birth: "", address: "", preferences: "",
    });
  }

  function startEdit(g: Guest) {
    setEditing(g);
    setForm({
      full_name: g.full_name,
      email: g.email ?? "",
      phone: g.phone ?? "",
      id_type: g.id_type ?? "",
      id_number: g.id_number ?? "",
      nationality: g.nationality ?? "",
      date_of_birth: g.date_of_birth ?? "",
      address: g.address ?? "",
      preferences: g.preferences ?? "",
    });
  }

  const createGuest = useMutation({
    mutationFn: async () =>
      (await api.post<Guest>("/api/v1/guests", {
        property_id: propertyId,
        full_name: form.full_name,
        email: form.email || null,
        phone: form.phone || null,
        id_type: form.id_type || null,
        id_number: form.id_number || null,
        nationality: form.nationality || null,
        date_of_birth: form.date_of_birth || null,
        address: form.address || null,
        preferences: form.preferences || null,
      })).data,
    onSuccess: () => {
      setErr(""); resetForm();
      qc.invalidateQueries({ queryKey: ["guests", propertyId] });
    },
    onError: (e) => setErr(apiErrorMessage(e)),
  });

  const updateGuest = useMutation({
    mutationFn: async () =>
      (await api.patch<Guest>(`/api/v1/guests/${editing!.id}`, {
        full_name: form.full_name,
        email: form.email || null,
        phone: form.phone || null,
        id_type: form.id_type || null,
        id_number: form.id_number || null,
        nationality: form.nationality || null,
        date_of_birth: form.date_of_birth || null,
        address: form.address || null,
        preferences: form.preferences || null,
      })).data,
    onSuccess: () => {
      setErr(""); resetForm();
      qc.invalidateQueries({ queryKey: ["guests", propertyId] });
    },
    onError: (e) => setErr(apiErrorMessage(e)),
  });

  const toggleBlacklist = useMutation({
    mutationFn: async ({ id, blacklist }: { id: string; blacklist: boolean }) =>
      (await api.patch(`/api/v1/guests/${id}/blacklist`, {
        is_blacklisted: blacklist,
        reason: blacklist ? "Flagged from UI" : null,
      })).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["guests", propertyId] }),
    onError: (e) => setErr(apiErrorMessage(e)),
  });

  const anonymise = useMutation({
    mutationFn: async (id: string) => (await api.delete(`/api/v1/guests/${id}`)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["guests", propertyId] }),
    onError: (e) => setErr(apiErrorMessage(e)),
  });

  const busy = createGuest.isPending || updateGuest.isPending;

  return (
    <div>
      <h1 className="text-2xl font-semibold mb-4">Guests</h1>
      {err && <ErrorText>{err}</ErrorText>}

      {/* Create / edit form */}
      <div className="bg-white rounded shadow p-4 mb-6">
        <h2 className="font-medium mb-2">{editing ? "Edit guest" : "Add guest"}</h2>
        <div className="grid grid-cols-3 gap-2">
          <div><Label>Full name</Label>
            <Input value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} /></div>
          <div><Label>Email</Label>
            <Input value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
          <div><Label>Phone</Label>
            <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
          <div><Label>ID type</Label>
            <select value={form.id_type} onChange={(e) => setForm({ ...form, id_type: e.target.value })}
              className="w-full border rounded px-2 py-1 text-sm">
              <option value="">—</option>
              <option value="passport">Passport</option>
              <option value="national_id">National ID</option>
              <option value="driver_license">Driver licence</option>
            </select></div>
          <div><Label>ID number</Label>
            <Input value={form.id_number} onChange={(e) => setForm({ ...form, id_number: e.target.value })} /></div>
          <div><Label>Nationality</Label>
            <Input value={form.nationality} onChange={(e) => setForm({ ...form, nationality: e.target.value })} /></div>
          <div><Label>Date of birth</Label>
            <Input type="date" value={form.date_of_birth}
              onChange={(e) => setForm({ ...form, date_of_birth: e.target.value })} /></div>
          <div className="col-span-2"><Label>Address</Label>
            <Input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></div>
        </div>
        <div className="flex gap-2 mt-3">
          <Button onClick={() => editing ? updateGuest.mutate() : createGuest.mutate()}
            disabled={!form.full_name || busy}>
            {busy ? "Saving…" : editing ? "Save" : "Add guest"}
          </Button>
          {editing && (
            <Button onClick={resetForm} className="!bg-slate-500 hover:!bg-slate-400">Cancel</Button>
          )}
        </div>
      </div>

      {/* List */}
      <table className="w-full bg-white rounded shadow text-sm">
        <thead className="bg-slate-100 text-left">
          <tr>
            <th className="p-3">Name</th>
            <th className="p-3">Contact</th>
            <th className="p-3">Stays</th>
            <th className="p-3">Status</th>
            <th className="p-3" />
          </tr>
        </thead>
        <tbody>
          {guests.isLoading && (
            <tr><td className="p-3 text-slate-500" colSpan={5}>Loading guests…</td></tr>
          )}
          {guests.data?.length === 0 && (
            <tr><td className="p-3 text-slate-500" colSpan={5}>No guests yet.</td></tr>
          )}
          {guests.data?.map((g) => (
            <tr key={g.id} className={`border-t ${g.is_blacklisted ? "bg-red-50" : ""}`}>
              <td className="p-3">
                <span className={g.is_blacklisted ? "text-red-700 font-medium" : ""}>{g.full_name}</span>
                {g.is_blacklisted && (
                  <span className="ml-2 text-xs text-red-600">blacklisted</span>
                )}
              </td>
              <td className="p-3 text-xs">
                {g.email ?? "—"}<br />{g.phone ?? "—"}
              </td>
              <td className="p-3">{g.total_stays}</td>
              <td className="p-3">
                {g.anonymised_at ? (
                  <span className="text-slate-400 text-xs">anonymised</span>
                ) : (
                  <span className="text-xs text-slate-600">
                    {g.last_stay_at ? `last: ${new Date(g.last_stay_at).toLocaleDateString()}` : "new"}
                  </span>
                )}
              </td>
              <td className="p-3">
                <div className="flex gap-2 flex-wrap">
                  <button onClick={() => startEdit(g)}
                    className="text-sm text-slate-600 hover:underline">Edit</button>
                  <button onClick={() => toggleBlacklist.mutate({ id: g.id, blacklist: !g.is_blacklisted })}
                    className={`text-sm hover:underline ${g.is_blacklisted ? "text-green-600" : "text-red-600"}`}>
                    {g.is_blacklisted ? "Unblock" : "Blacklist"}
                  </button>
                  {!g.anonymised_at && (
                    <button onClick={() => {
                      if (confirm("Anonymise this guest? PII will be scrubbed.")) anonymise.mutate(g.id);
                    }} className="text-sm text-slate-500 hover:underline">Anonymise</button>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}