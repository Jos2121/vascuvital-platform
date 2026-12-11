// src/components/admin/patients-view.tsx — CRM de pacientes.
"use client";

import { useEffect, useState, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Search } from "lucide-react";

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
}

interface Appointment {
  id: string;
  startAt: string;
  status: string;
  doctor: { name: string };
  notes: string | null;
}

export function PatientsView() {
  const [patients, setPatients] = useState<Patient[]>([]);
  const [q, setQ] = useState("");
  const [mode, setMode] = useState("");
  const [loading, setLoading] = useState(false);
  const [editing, setEditing] = useState<Patient | null>(null);
  const [history, setHistory] = useState<Appointment[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (mode) params.set("mode", mode);
    const res = await fetch(`/api/admin/patients?${params}`);
    const data = await res.json();
    setPatients(data.patients ?? []);
    setLoading(false);
  }, [q, mode]);

  // Debounce de búsqueda.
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

  return (
    <div className="space-y-4">
      {/* Filtros */}
      <div className="flex flex-wrap items-end gap-3">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Buscar por nombre o WhatsApp ID…"
            className="pl-9"
          />
        </div>
        <div className="w-48">
          <Select value={mode} onChange={(e) => setMode(e.target.value)}>
            <option value="">Todos</option>
            <option value="IA">IA</option>
            <option value="HUMANO">Humano</option>
          </Select>
        </div>
      </div>

      {/* Tabla */}
      <div className="overflow-x-auto rounded-lg border bg-white">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Paciente</th>
              <th className="px-4 py-3">WhatsApp</th>
              <th className="px-4 py-3">Modo</th>
              <th className="px-4 py-3">Seguimiento 1</th>
              <th className="px-4 py-3">Seguimiento 2</th>
              <th className="px-4 py-3">Seguimiento 3</th>
              <th className="px-4 py-3">Recordatorio</th>
              <th className="px-4 py-3">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {loading && (
              <tr><td colSpan={8} className="px-4 py-8 text-center text-slate-400">Cargando…</td></tr>
            )}
            {!loading && patients.length === 0 && (
              <tr><td colSpan={8} className="px-4 py-8 text-center text-slate-400">Sin resultados.</td></tr>
            )}
            {patients.map((p) => (
              <tr key={p.id} className="hover:bg-slate-50">
                <td className="px-4 py-3 font-medium">{p.fullName ?? "—"}</td>
                <td className="px-4 py-3 text-slate-500">{p.waId}</td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2">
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
                <td className="px-4 py-3">
                  <Input
                    value={p.followup1}
                    onChange={(e) => updateField(p, "followup1", e.target.value)}
                    className="h-8 w-32"
                  />
                </td>
                <td className="px-4 py-3">
                  <Input
                    value={p.followup2}
                    onChange={(e) => updateField(p, "followup2", e.target.value)}
                    className="h-8 w-32"
                  />
                </td>
                <td className="px-4 py-3">
                  <Input
                    value={p.followup3}
                    onChange={(e) => updateField(p, "followup3", e.target.value)}
                    className="h-8 w-32"
                  />
                </td>
                <td className="px-4 py-3">
                  <Input
                    value={p.reminderStatus}
                    onChange={(e) => updateField(p, "reminderStatus", e.target.value)}
                    className="h-8 w-32"
                  />
                </td>
                <td className="px-4 py-3">
                  <Button variant="ghost" size="sm" onClick={() => openHistory(p)}>
                    Historial
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Drawer historial */}
      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        {editing && (
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Historial de citas — {editing.fullName ?? editing.waId}</DialogTitle>
            </DialogHeader>
            {historyLoading ? (
              <p className="text-sm text-slate-400">Cargando…</p>
            ) : history.length === 0 ? (
              <p className="text-sm text-slate-400">Sin citas registradas.</p>
            ) : (
              <div className="space-y-2">
                {history.map((a) => (
                  <div key={a.id} className="rounded-md border p-3 text-sm">
                    <div className="flex justify-between">
                      <span className="font-medium">{a.doctor.name}</span>
                      <Badge variant="outline">{a.status}</Badge>
                    </div>
                    <p className="text-slate-500">
                      {new Date(a.startAt).toLocaleString("es-PE", { timeZone: "America/Lima" })}
                    </p>
                    {a.notes && <p className="mt-1 text-slate-600">{a.notes}</p>}
                  </div>
                ))}
              </div>
            )}
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}
