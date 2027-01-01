import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api, apiErrorMessage } from "../../lib/api";
import type { User } from "../../types/api";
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

const ROLES = [
  "super_admin", "general_manager", "front_desk", "reception_supervisor",
  "cashier", "storekeeper", "accountant", "auditor", "housekeeping",
];

export function UsersPage() {
  const qc = useQueryClient();
  const [err, setErr] = useState("");
  const [editing, setEditing] = useState<User | null>(null);
  const [resetTarget, setResetTarget] = useState<User | null>(null);

  const users = useQuery({
    queryKey: ["users"],
    queryFn: async () => (await api.get<User[]>("/api/v1/users")).data,
  });

  const [form, setForm] = useState({
    email: "", full_name: "", password: "", role: "front_desk", is_active: true,
  });

  function resetForm() {
    setEditing(null);
    setForm({ email: "", full_name: "", password: "", role: "front_desk", is_active: true });
  }

  function startEdit(u: User) {
    setEditing(u);
    setForm({
      email: u.email, full_name: u.full_name, password: "",
      role: u.role, is_active: u.is_active,
    });
  }

  const createUser = useMutation({
    mutationFn: async () =>
      (await api.post<User>("/api/v1/users", {
        email: form.email,
        full_name: form.full_name,
        password: form.password,
        role: form.role,
        is_active: form.is_active,
      })).data,
    onSuccess: () => {
      setErr(""); resetForm();
      qc.invalidateQueries({ queryKey: ["users"] });
    },
    onError: (e) => setErr(apiErrorMessage(e)),
  });

  const updateUser = useMutation({
    mutationFn: async () =>
      (await api.patch<User>(`/api/v1/users/${editing!.id}`, {
        full_name: form.full_name,
        role: form.role,
        is_active: form.is_active,
      })).data,
    onSuccess: () => {
      setErr(""); resetForm();
      qc.invalidateQueries({ queryKey: ["users"] });
    },
    onError: (e) => setErr(apiErrorMessage(e)),
  });

  const resetPassword = useMutation({
    mutationFn: async () =>
      (await api.post(`/api/v1/users/${resetTarget!.id}/reset-password`, {
        new_password: form.password,
      })).data,
    onSuccess: () => {
      setErr(""); setResetTarget(null);
      setForm({ ...form, password: "" });
    },
    onError: (e) => setErr(apiErrorMessage(e)),
  });

  const busy = createUser.isPending || updateUser.isPending || resetPassword.isPending;

  function submit() {
    if (!form.email || !form.full_name) return setErr("Email and full name are required");
    if (!editing && form.password.length < 8) return setErr("Password must be at least 8 characters");
    editing ? updateUser.mutate() : createUser.mutate();
  }

  return (
    <div>
      <PageHeader title="Users" subtitle="Manage staff accounts, roles and access" />
      {err && <ErrorText>{err}</ErrorText>}

      <Card className="mb-4">
        <CardHeader title={editing ? `Edit ${editing.email}` : "Create user"} />
        <CardBody>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <Label>Email</Label>
              <Input value={form.email} disabled={!!editing}
                onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </div>
            <div>
              <Label>Full name</Label>
              <Input value={form.full_name}
                onChange={(e) => setForm({ ...form, full_name: e.target.value })} />
            </div>
            <div>
              <Label>Role</Label>
              <Select value={form.role}
                onChange={(e) => setForm({ ...form, role: e.target.value })}>
                {ROLES.map((r) => (
                  <option key={r} value={r}>{r.replace(/_/g, " ")}</option>
                ))}
              </Select>
            </div>
            {!editing && (
              <div>
                <Label>Password (min 8)</Label>
                <Input type="password" value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })} />
              </div>
            )}
          </div>
          <div className="mt-3 flex items-center gap-3">
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={form.is_active}
                onChange={(e) => setForm({ ...form, is_active: e.target.checked })} />
              Active
            </label>
            <Button onClick={submit} disabled={busy}>
              {busy ? "Saving…" : editing ? "Save" : "Create user"}
            </Button>
            {editing && (
              <Button variant="secondary" onClick={resetForm}>Cancel</Button>
            )}
          </div>
        </CardBody>
      </Card>

      {resetTarget && (
        <Card className="mb-4 border-amber-300">
          <CardHeader title={`Reset password for ${resetTarget.email}`} />
          <CardBody>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
              <div className="flex-1">
                <Label>New password</Label>
                <Input type="password" value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })} />
              </div>
              <Button variant="danger" onClick={() => resetPassword.mutate()}
                disabled={form.password.length < 8 || busy}>Reset</Button>
              <Button variant="ghost" onClick={() => setResetTarget(null)}>Cancel</Button>
            </div>
          </CardBody>
        </Card>
      )}

      <div className="table-wrapper">
        <table className="table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Email</th>
              <th>Role</th>
              <th>Active</th>
              <th className="text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {users.isLoading && (
              <tr><td colSpan={5} className="text-center text-slate-400">Loading…</td></tr>
            )}
            {users.data?.map((u) => (
              <tr key={u.id}>
                <td className="font-medium text-slate-900">{u.full_name}</td>
                <td>{u.email}</td>
                <td><Badge tone="info">{u.role.replace(/_/g, " ")}</Badge></td>
                <td>
                  <Badge tone={u.is_active ? "success" : "neutral"}>
                    {u.is_active ? "yes" : "no"}
                  </Badge>
                </td>
                <td>
                  <div className="flex justify-end gap-2">
                    <Button size="sm" variant="ghost" onClick={() => startEdit(u)}>Edit</Button>
                    <Button size="sm" variant="ghost"
                      onClick={() => { setResetTarget(u); setForm({ ...form, password: "" }); }}>
                      Reset password
                    </Button>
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