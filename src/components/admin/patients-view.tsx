// src/components/admin/patients-view.tsx — CRM de pacientes.
"use client";

import { useEffect, useState, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Search, History, UserPlus, Users, XCircle, Trash2, Pencil } from "lucide-react";

interface Patient {
  id: string;
  waId: string;
  fullName: string | null;
  whatsappName: string | null;
  attentionMode: "IA" | "HUMANO";
  followup1: string;
  followup2: string;
  followup3: string;
  reminderStatus: string;
  nextAppointmentAt: string | null;
  notes: string | null;
}

interface Appointment {
  id: string;
  startAt: string;
  status: string;
  doctor: { name: string };
  notes: string | null;
}

const STATUS_VARIANT: Record<string, "default" | "secondary" | "destructive" | "success" | "outline"> = {
  CONFIRMED: "default",
  COMPLETED: "success",
  CANCELLED: "destructive",
  NO_SHOW: "secondary",
};

type CreateForm = {
  waId: string;
  fullName: string;
  whatsappName: string;
  attentionMode: "IA" | "HUMANO";
  notes: string;
};

const EMPTY_FORM: CreateForm = {
  waId: "",
  fullName: "",
  whatsappName: "",
  attentionMode: "IA",
  notes: "",
};

type EditForm = {
  waId: string;
  fullName: string;
  whatsappName: string;
  attentionMode: "IA" | "HUMANO";
  followup1: string;
  followup2: string;
  followup3: string;
  reminderStatus: string;
  notes: string;
};

export function PatientsView() {
  const [patients, setPatients] = useState<Patient[]>([]);
  const [q, setQ] = useState("");
  const [mode, setMode] = useState("");
  const [loading, setLoading] = useState(false);
  const [editing, setEditing] = useState<Patient | null>(null);
  const [history, setHistory] = useState<Appointment[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const PAGE_SIZE = 10;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  // Modal crear paciente
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState<CreateForm>(EMPTY_FORM);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Eliminar paciente
  const [deleteTarget, setDeleteTarget] = useState<Patient | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Editar paciente
  const [editTarget, setEditTarget] = useState<Patient | null>(null);
  const [editForm, setEditForm] = useState<EditForm>({
    waId: "",
    fullName: "",
    whatsappName: "",
    attentionMode: "IA",
    followup1: "",
    followup2: "",
    followup3: "",
    reminderStatus: "",
    notes: "",
  });
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (mode) params.set("mode", mode);
    params.set("page", String(page));
    const res = await fetch(`/api/admin/patients?${params}`);
    const data = await res.json();
    setPatients(data.patients ?? []);
    setTotal(data.total ?? 0);
    setLoading(false);
  }, [q, mode, page]);

  useEffect(() => {
    const t = setTimeout(load, 300);
    return () => clearTimeout(t);
  }, [load]);

  async function toggleMode(p: Patient) {
    const next = p.attentionMode === "IA" ? "HUMANO" : "IA";
    setPatients((prev) => prev.map((x) => x.id === p.id ? { ...x, attentionMode: next } : x));
    await fetch(`/api/admin/patients/${p.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ attentionMode: next }),
    });
  }

  async function updateField(p: Patient, field: "followup1" | "followup2" | "followup3" | "reminderStatus", value: string) {
    setPatients((prev) => prev.map((x) => x.id === p.id ? { ...x, [field]: value } : x));
    await fetch(`/api/admin/patients/${p.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ [field]: value }),
    });
  }

  async function openHistory(p: Patient) {
    setEditing(p);
    setHistoryLoading(true);
    const res = await fetch(`/api/admin/patients/${p.id}/appointments`);
    const data = await res.json();
    setHistory(data.appointments ?? []);
    setHistoryLoading(false);
  }

  function openCreate() {
    setForm(EMPTY_FORM);
    setError(null);
    setCreateOpen(true);
  }

  async function createPatient() {
    if (!form.waId.trim()) {
      setError("El número de WhatsApp es obligatorio.");
      return;
    }
    setSaving(true);
    setError(null);
    const res = await fetch("/api/admin/patients", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        waId: form.waId,
        fullName: form.fullName || null,
        whatsappName: form.whatsappName || null,
        attentionMode: form.attentionMode,
        notes: form.notes || null,
      }),
    });
    setSaving(false);
    if (res.status === 409) {
      setError("Ya existe un paciente con ese número de WhatsApp.");
      return;
    }
    if (res.status === 400) {
      const data = await res.json();
      setError(data.message ?? "Datos inválidos.");
      return;
    }
    if (!res.ok) {
      setError("Error al crear el paciente.");
      return;
    }
    setCreateOpen(false);
    load();
  }

  async function deletePatient() {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError(null);
    const res = await fetch(`/api/admin/patients/${deleteTarget.id}`, { method: "DELETE" });
    setDeleting(false);
    if (res.status === 409) {
      const data = await res.json();
      setDeleteError(data.message ?? "No se puede eliminar el paciente.");
      return;
    }
    if (!res.ok) {
      setDeleteError("Error al eliminar el paciente.");
      return;
    }
    setDeleteTarget(null);
    setDeleteError(null);
    load();
  }

  function openEdit(p: Patient) {
    setEditTarget(p);
    setEditForm({
      waId: p.waId,
      fullName: p.fullName ?? "",
      whatsappName: p.whatsappName ?? "",
      attentionMode: p.attentionMode,
      followup1: p.followup1,
      followup2: p.followup2,
      followup3: p.followup3,
      reminderStatus: p.reminderStatus,
      notes: p.notes ?? "",
    });
    setEditError(null);
  }

  async function saveEdit() {
    if (!editTarget) return;
    setEditSaving(true);
    setEditError(null);
    const res = await fetch(`/api/admin/patients/${editTarget.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        waId: editForm.waId,
        fullName: editForm.fullName || null,
        whatsappName: editForm.whatsappName || null,
        attentionMode: editForm.attentionMode,
        followup1: editForm.followup1,
        followup2: editForm.followup2,
        followup3: editForm.followup3,
        reminderStatus: editForm.reminderStatus,
        notes: editForm.notes || null,
      }),
    });
    setEditSaving(false);
    if (res.status === 400) {
      const data = await res.json().catch(() => null);
      setEditError(data?.message ?? "Datos inválidos.");
      return;
    }
    if (res.status === 409) {
      const data = await res.json().catch(() => null);
      setEditError(data?.message ?? "Ya existe un paciente con ese número de WhatsApp.");
      return;
    }
    if (!res.ok) {
      setEditError("Error al guardar los cambios.");
      return;
    }
    setEditTarget(null);
    load();
  }

  return (
    <div className="space-y-6">
      {/* Encabezado */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3.5">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-600 ring-1 ring-blue-100">
            <Users className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Pacientes</h1>
            <p className="mt-0.5 text-sm text-slate-500">Gestión de pacientes y modo de atención (IA / Humano)</p>
          </div>
        </div>
        <Button onClick={openCreate} className="gap-2">
          <UserPlus className="h-4 w-4" /> Nuevo paciente
        </Button>
      </div>

      {/* Filtros */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input
            value={q}
            onChange={(e) => { setQ(e.target.value); setPage(1); }}
            placeholder="Buscar por nombre o WhatsApp ID…"
            className="pl-10"
          />
        </div>
        <div className="w-40">
          <Select value={mode} onChange={(e) => { setMode(e.target.value); setPage(1); }}>
            <option value="">Todos</option>
            <option value="IA">IA</option>
            <option value="HUMANO">Humano</option>
          </Select>
        </div>
      </div>

      {/* Tabla */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-5 py-3.5 font-semibold">Paciente</th>
                <th className="px-5 py-3.5 font-semibold">WhatsApp</th>
                <th className="px-5 py-3.5 font-semibold">Modo</th>
                <th className="px-5 py-3.5 font-semibold">Seg. 1</th>
                <th className="px-5 py-3.5 font-semibold">Seg. 2</th>
                <th className="px-5 py-3.5 font-semibold">Seg. 3</th>
                <th className="px-5 py-3.5 font-semibold">Recordatorio</th>
                <th className="px-5 py-3.5 font-semibold text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading && (
                <tr><td colSpan={8} className="px-5 py-12 text-center text-slate-400">Cargando…</td></tr>
              )}
              {!loading && patients.length === 0 && (
                <tr><td colSpan={8} className="px-5 py-12 text-center text-slate-400">Sin resultados. Usa “Nuevo paciente” para agregar uno manualmente.</td></tr>
              )}
              {patients.map((p) => (
                <tr key={p.id} className="transition-colors hover:bg-slate-50">
                  <td className="px-5 py-3.5 font-medium text-slate-900">{p.fullName ?? "—"}</td>
                  <td className="px-5 py-3.5 text-slate-500">{p.waId}</td>
                  <td className="px-5 py-3.5">
                    <div className="flex items-center gap-2.5">
                      <Switch
                        checked={p.attentionMode === "HUMANO"}
                        onCheckedChange={() => toggleMode(p)}
                        aria-label="Cambiar modo"
                      />
                      <Badge variant={p.attentionMode === "IA" ? "default" : "secondary"}>
                        {p.attentionMode === "IA" ? "IA" : "Humano"}
                      </Badge>
                    </div>
                  </td>
                  <td className="px-5 py-3.5">
                    <Input value={p.followup1} onChange={(e) => updateField(p, "followup1", e.target.value)} className="h-8 w-28 border-slate-200 text-xs" />
                  </td>
                  <td className="px-5 py-3.5">
                    <Input value={p.followup2} onChange={(e) => updateField(p, "followup2", e.target.value)} className="h-8 w-28 border-slate-200 text-xs" />
                  </td>
                  <td className="px-5 py-3.5">
                    <Input value={p.followup3} onChange={(e) => updateField(p, "followup3", e.target.value)} className="h-8 w-28 border-slate-200 text-xs" />
                  </td>
                  <td className="px-5 py-3.5">
                    <Input value={p.reminderStatus} onChange={(e) => updateField(p, "reminderStatus", e.target.value)} className="h-8 w-28 border-slate-200 text-xs" />
                  </td>
                  <td className="px-5 py-3.5">
                    <div className="flex items-center justify-end gap-1">
                      <Button variant="ghost" size="sm" onClick={() => openHistory(p)} className="gap-1.5 text-slate-500 hover:text-blue-600">
                        <History className="h-3.5 w-3.5" />
                        Historial
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => openEdit(p)}
                        className="gap-1.5 text-slate-500 hover:text-blue-600"
                        aria-label="Editar paciente"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Editar
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => { setDeleteTarget(p); setDeleteError(null); }}
                        className="gap-1.5 text-slate-500 hover:text-red-600"
                        aria-label="Eliminar paciente"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Paginación */}
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-slate-500">
          {loading ? "Cargando…" : `${total} paciente${total === 1 ? "" : "s"} · página ${page} de ${totalPages}`}
        </p>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page <= 1 || loading}>
            Anterior
          </Button>
          <Button variant="outline" size="sm" onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={page >= totalPages || loading}>
            Siguiente
          </Button>
        </div>
      </div>

      {/* Modal historial */}
      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        {editing && (
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Historial de citas</DialogTitle>
              <p className="text-sm text-slate-500">{editing.fullName ?? editing.waId}</p>
            </DialogHeader>
            {historyLoading ? (
              <p className="py-8 text-center text-sm text-slate-400">Cargando…</p>
            ) : history.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-400">Sin citas registradas.</p>
            ) : (
              <div className="space-y-3">
                {history.map((a) => (
                  <div key={a.id} className="flex items-start justify-between rounded-lg border border-slate-200 p-4">
                    <div>
                      <p className="font-medium text-slate-900">{a.doctor.name}</p>
                      <p className="mt-0.5 text-sm text-slate-500">
                        {new Date(a.startAt).toLocaleString("es-PE", { timeZone: "America/Lima", dateStyle: "medium", timeStyle: "short" })}
                      </p>
                      {a.notes && <p className="mt-2 text-sm text-slate-600">{a.notes}</p>}
                    </div>
                    <Badge variant={STATUS_VARIANT[a.status] ?? "outline"}>{a.status}</Badge>
                  </div>
                ))}
              </div>
            )}
          </DialogContent>
        )}
      </Dialog>

      {/* Modal crear paciente */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Nuevo paciente</DialogTitle>
            <DialogDescription>Registra un paciente de forma manual en la plataforma.</DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-2">
              <Label>WhatsApp (número) <span className="text-destructive">*</span></Label>
              <Input
                value={form.waId}
                onChange={(e) => setForm({ ...form, waId: e.target.value })}
                placeholder="Ej. 51987654321 (solo dígitos)"
                inputMode="tel"
              />
              <p className="text-xs text-slate-400">Identificador único del paciente. Se guardan solo los dígitos.</p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Nombre completo</Label>
                <Input
                  value={form.fullName}
                  onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                  placeholder="Ej. María García"
                />
              </div>
              <div className="space-y-2">
                <Label>Nombre de WhatsApp</Label>
                <Input
                  value={form.whatsappName}
                  onChange={(e) => setForm({ ...form, whatsappName: e.target.value })}
                  placeholder="Opcional"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label>Modo de atención</Label>
              <Select
                value={form.attentionMode}
                onChange={(e) => setForm({ ...form, attentionMode: e.target.value as "IA" | "HUMANO" })}
              >
                <option value="IA">IA</option>
                <option value="HUMANO">Humano</option>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Notas</Label>
              <Textarea
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                placeholder="Opcional — antecedentes, observaciones, etc."
                rows={3}
                className="min-h-[80px]"
              />
            </div>

            {error && (
              <p className="flex items-center gap-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-destructive">
                <XCircle className="h-4 w-4 shrink-0" /> {error}
              </p>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancelar</Button>
            <Button onClick={createPatient} disabled={saving}>
              {saving ? "Guardando…" : "Crear paciente"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal editar paciente */}
      <Dialog open={!!editTarget} onOpenChange={(o) => { if (!o) { setEditTarget(null); setEditError(null); } }}>
        {editTarget && (
          <DialogContent>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Pencil className="h-4 w-4 text-blue-600" /> Editar paciente
              </DialogTitle>
              <DialogDescription>
                Modifica los datos del paciente. El número de WhatsApp no se puede cambiar una vez creado.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4">
              <div className="space-y-2">
                <Label>WhatsApp (número) <span className="text-destructive">*</span></Label>
                <Input
                  value={editForm.waId}
                  onChange={(e) => setEditForm({ ...editForm, waId: e.target.value })}
                  placeholder="Ej. 51987654321 (solo dígitos)"
                  inputMode="tel"
                />
                <p className="text-xs text-slate-400">Identificador único del paciente. Si lo cambias, no debe pertenecer a otro paciente.</p>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>Nombre completo</Label>
                  <Input
                    value={editForm.fullName}
                    onChange={(e) => setEditForm({ ...editForm, fullName: e.target.value })}
                    placeholder="Ej. María García"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Nombre de WhatsApp</Label>
                  <Input
                    value={editForm.whatsappName}
                    onChange={(e) => setEditForm({ ...editForm, whatsappName: e.target.value })}
                    placeholder="Opcional"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label>Modo de atención</Label>
                <Select
                  value={editForm.attentionMode}
                  onChange={(e) => setEditForm({ ...editForm, attentionMode: e.target.value as "IA" | "HUMANO" })}
                >
                  <option value="IA">IA</option>
                  <option value="HUMANO">Humano</option>
                </Select>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="space-y-2">
                  <Label>Seg. 1</Label>
                  <Input
                    value={editForm.followup1}
                    onChange={(e) => setEditForm({ ...editForm, followup1: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Seg. 2</Label>
                  <Input
                    value={editForm.followup2}
                    onChange={(e) => setEditForm({ ...editForm, followup2: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Seg. 3</Label>
                  <Input
                    value={editForm.followup3}
                    onChange={(e) => setEditForm({ ...editForm, followup3: e.target.value })}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label>Recordatorio</Label>
                <Input
                  value={editForm.reminderStatus}
                  onChange={(e) => setEditForm({ ...editForm, reminderStatus: e.target.value })}
                />
              </div>

              <div className="space-y-2">
                <Label>Notas</Label>
                <Textarea
                  value={editForm.notes}
                  onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })}
                  placeholder="Opcional — antecedentes, observaciones, etc."
                  rows={3}
                  className="min-h-[80px]"
                />
              </div>

              {editError && (
                <p className="flex items-center gap-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-destructive">
                  <XCircle className="h-4 w-4 shrink-0" /> {editError}
                </p>
              )}
            </div>

            <DialogFooter>
              <Button variant="outline" onClick={() => { setEditTarget(null); setEditError(null); }} disabled={editSaving}>
                Cancelar
              </Button>
              <Button onClick={saveEdit} disabled={editSaving} className="gap-1.5">
                <Pencil className="h-3.5 w-3.5" />
                {editSaving ? "Guardando…" : "Guardar cambios"}
              </Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>

      {/* Modal eliminar paciente */}
      <Dialog open={!!deleteTarget} onOpenChange={(o) => { if (!o) { setDeleteTarget(null); setDeleteError(null); } }}>
        {deleteTarget && (
          <DialogContent>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Trash2 className="h-4 w-4 text-red-600" /> Eliminar paciente
              </DialogTitle>
              <DialogDescription>
                Esta acción no se puede deshacer. El paciente se borrará definitivamente de la base de datos.
              </DialogDescription>
            </DialogHeader>

            <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3.5">
              <p className="text-sm text-slate-700">
                <span className="font-semibold">{deleteTarget.fullName ?? "Sin nombre"}</span>
              </p>
              <p className="mt-1 text-sm text-slate-500">WhatsApp: {deleteTarget.waId}</p>
            </div>

            {deleteError && (
              <p className="flex items-start gap-2 rounded-lg bg-red-50 px-3 py-2.5 text-sm text-destructive">
                <XCircle className="h-4 w-4 shrink-0 mt-0.5" /> {deleteError}
              </p>
            )}

            <DialogFooter>
              <Button variant="outline" onClick={() => { setDeleteTarget(null); setDeleteError(null); }} disabled={deleting}>
                Cancelar
              </Button>
              <Button variant="destructive" onClick={deletePatient} disabled={deleting} className="gap-1.5">
                <Trash2 className="h-3.5 w-3.5" /> {deleting ? "Eliminando…" : "Eliminar definitivamente"}
              </Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}
