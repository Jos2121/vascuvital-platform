// src/components/admin/schedules-view.tsx — Gestión de turnos + excepciones.
"use client";

import { useEffect, useState, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Trash2, Plus, CalendarOff, Clock, User } from "lucide-react";

const DAYS_ES = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];

interface Doctor { id: string; name: string; colorHex: string | null; schedules: Schedule[] }
interface Schedule { id: string; dayOfWeek: number; startTime: string; endTime: string; shiftLabel: string; isActive: boolean }
interface Exception { id: string; date: string; type: string; reason: string | null; doctor: { name: string } | null; startTime: string | null; endTime: string | null; }

const EXC_VARIANT: Record<string, "destructive" | "secondary" | "default"> = {
  HOLIDAY: "destructive",
  DAY_OFF: "secondary",
  CUSTOM_SHIFT: "default",
};
const EXC_LABEL: Record<string, string> = { HOLIDAY: "Feriado", DAY_OFF: "Día libre", CUSTOM_SHIFT: "Turno especial" };

export function SchedulesView() {
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [exceptions, setExceptions] = useState<Exception[]>([]);
  const [newExc, setNewExc] = useState({ date: "", type: "HOLIDAY", doctorId: "", reason: "", startTime: "", endTime: "" });

  const load = useCallback(async () => {
    const [dRes, eRes] = await Promise.all([
      fetch("/api/admin/doctors"),
      fetch("/api/admin/exceptions"),
    ]);
    setDoctors((await dRes.json()).doctors ?? []);
    setExceptions((await eRes.json()).exceptions ?? []);
  }, []);

  useEffect(() => { load(); }, [load]);

  async function addSchedule(doctorId: string) {
    const res = await fetch("/api/admin/schedules", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ doctorId, dayOfWeek: 1, startTime: "09:00", endTime: "13:00", shiftLabel: "Manana" }),
    });
    if (res.ok) load();
  }

  async function updateSchedule(id: string, data: Record<string, unknown>) {
    await fetch(`/api/admin/schedules/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    load();
  }

  async function deleteSchedule(id: string) {
    await fetch(`/api/admin/schedules/${id}`, { method: "DELETE" });
    load();
  }

  async function addException() {
    if (!newExc.date) return;
    const body: Record<string, unknown> = {
      date: newExc.date,
      type: newExc.type,
      doctorId: newExc.doctorId || null,
      reason: newExc.reason || null,
    };
    if (newExc.type === "CUSTOM_SHIFT") {
      body.startTime = newExc.startTime || null;
      body.endTime = newExc.endTime || null;
    }
    const res = await fetch("/api/admin/exceptions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (res.ok) {
      setNewExc({ date: "", type: "HOLIDAY", doctorId: "", reason: "", startTime: "", endTime: "" });
      load();
    }
  }

  async function deleteException(id: string) {
    await fetch(`/api/admin/exceptions/${id}`, { method: "DELETE" });
    load();
  }

  return (
    <div className="space-y-8">
      {/* ── Turnos semanales por doctor ──────────────────────────────────────── */}
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <Clock className="h-5 w-5 text-slate-400" />
          <h2 className="text-lg font-semibold text-slate-900">Turnos semanales</h2>
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          {doctors.map((doc) => (
            <Card key={doc.id}>
              <CardHeader>
                <CardTitle className="flex items-center gap-2.5 text-base">
                  <span className="h-3.5 w-3.5 rounded-full ring-2 ring-slate-100" style={{ background: doc.colorHex ?? "#2563eb" }} />
                  {doc.name}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {doc.schedules.map((s) => (
                    <div key={s.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 p-2.5">
                      <Select
                        value={String(s.dayOfWeek)}
                        onChange={(e) => updateSchedule(s.id, { dayOfWeek: Number(e.target.value) })}
                        className="h-9 w-32 text-[13px]"
                      >
                        {DAYS_ES.map((d, i) => <option key={i} value={i}>{d}</option>)}
                      </Select>
                      <Input type="time" value={s.startTime} onChange={(e) => updateSchedule(s.id, { startTime: e.target.value })} className="h-9 w-28" />
                      <span className="text-slate-300">→</span>
                      <Input type="time" value={s.endTime} onChange={(e) => updateSchedule(s.id, { endTime: e.target.value })} className="h-9 w-28" />
                      <Select value={s.shiftLabel} onChange={(e) => updateSchedule(s.id, { shiftLabel: e.target.value })} className="h-9 w-32 text-[13px]">
                        <option value="Manana">Mañana</option>
                        <option value="Tarde">Tarde</option>
                        <option value="Noche">Noche</option>
                      </Select>
                      <Button variant="ghost" size="icon" onClick={() => deleteSchedule(s.id)} className="h-9 w-9 text-slate-400 hover:bg-red-50 hover:text-red-600">
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                  <Button variant="outline" size="sm" onClick={() => addSchedule(doc.id)} className="mt-2 gap-1.5">
                    <Plus className="h-4 w-4" /> Agregar turno
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>

      {/* ── Feriados y excepciones ──────────────────────────────────────────── */}
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <CalendarOff className="h-5 w-5 text-slate-400" />
          <h2 className="text-lg font-semibold text-slate-900">Feriados y excepciones</h2>
        </div>

        {/* Formulario nuevo */}
        <Card>
          <CardContent className="pt-6">
            <div className="flex flex-wrap items-end gap-3">
              <div className="space-y-1.5">
                <Label>Fecha</Label>
                <Input type="date" value={newExc.date} onChange={(e) => setNewExc({ ...newExc, date: e.target.value })} className="w-40" />
              </div>
              <div className="space-y-1.5">
                <Label>Tipo</Label>
                <Select value={newExc.type} onChange={(e) => setNewExc({ ...newExc, type: e.target.value })} className="w-40">
                  <option value="HOLIDAY">Feriado</option>
                  <option value="DAY_OFF">Día libre</option>
                  <option value="CUSTOM_SHIFT">Turno especial</option>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Doctor</Label>
                <Select value={newExc.doctorId} onChange={(e) => setNewExc({ ...newExc, doctorId: e.target.value })} className="w-48">
                  <option value="">Todo el consultorio</option>
                  {doctors.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                </Select>
              </div>
              {newExc.type === "CUSTOM_SHIFT" && (
                <>
                  <div className="space-y-1.5">
                    <Label>Inicio</Label>
                    <Input type="time" value={newExc.startTime} onChange={(e) => setNewExc({ ...newExc, startTime: e.target.value })} className="w-28" />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Fin</Label>
                    <Input type="time" value={newExc.endTime} onChange={(e) => setNewExc({ ...newExc, endTime: e.target.value })} className="w-28" />
                  </div>
                </>
              )}
              <div className="space-y-1.5">
                <Label>Motivo</Label>
                <Input value={newExc.reason} onChange={(e) => setNewExc({ ...newExc, reason: e.target.value })} className="w-48" placeholder="Opcional" />
              </div>
              <Button onClick={addException} className="gap-1.5"><Plus className="h-4 w-4" /> Agregar</Button>
            </div>
          </CardContent>
        </Card>

        {/* Tabla de excepciones */}
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3.5 font-semibold">Fecha</th>
                  <th className="px-5 py-3.5 font-semibold">Tipo</th>
                  <th className="px-5 py-3.5 font-semibold">Doctor</th>
                  <th className="px-5 py-3.5 font-semibold">Horario</th>
                  <th className="px-5 py-3.5 font-semibold">Motivo</th>
                  <th className="px-5 py-3.5"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {exceptions.length === 0 && (
                  <tr><td colSpan={6} className="px-5 py-12 text-center text-slate-400">Sin excepciones.</td></tr>
                )}
                {exceptions.map((e) => (
                  <tr key={e.id} className="transition-colors hover:bg-slate-50">
                    <td className="px-5 py-3.5 font-medium text-slate-900">{e.date.slice(0, 10)}</td>
                    <td className="px-5 py-3.5">
                      <Badge variant={EXC_VARIANT[e.type] ?? "secondary"}>{EXC_LABEL[e.type] ?? e.type}</Badge>
                    </td>
                    <td className="px-5 py-3.5">
                      <span className="flex items-center gap-1.5 text-slate-500">
                        {e.doctor ? (<><User className="h-3.5 w-3.5" /> {e.doctor.name}</>) : "Todo el consultorio"}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-slate-500">
                      {e.startTime && e.endTime ? `${e.startTime} - ${e.endTime}` : "—"}
                    </td>
                    <td className="px-5 py-3.5 text-slate-500">{e.reason ?? "—"}</td>
                    <td className="px-5 py-3.5">
                      <Button variant="ghost" size="icon" onClick={() => deleteException(e.id)} className="h-9 w-9 text-slate-400 hover:bg-red-50 hover:text-red-600">
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
