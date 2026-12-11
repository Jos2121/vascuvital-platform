// src/components/admin/schedules-view.tsx — Gestión de turnos + excepciones.
"use client";

import { useEffect, useState, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Trash2, Plus } from "lucide-react";

const DAYS_ES = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];

interface Doctor { id: string; name: string; colorHex: string | null; schedules: Schedule[] }
interface Schedule { id: string; dayOfWeek: number; startTime: string; endTime: string; shiftLabel: string; isActive: boolean }
interface Exception { id: string; date: string; type: string; reason: string | null; doctor: { name: string } | null; startTime: string | null; endTime: string | null; }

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
    <div className="space-y-6">
      {/* Turnos semanales por doctor */}
      <div className="space-y-4">
        <h2 className="text-lg font-semibold">Turnos semanales</h2>
        {doctors.map((doc) => (
          <Card key={doc.id}>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <span className="h-3 w-3 rounded-full" style={{ background: doc.colorHex ?? "#2563eb" }} />
                {doc.name}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                {doc.schedules.map((s) => (
                  <div key={s.id} className="flex flex-wrap items-center gap-2">
                    <Select
                      value={String(s.dayOfWeek)}
                      onChange={(e) => updateSchedule(s.id, { dayOfWeek: Number(e.target.value) })}
                      className="w-32"
                    >
                      {DAYS_ES.map((d, i) => <option key={i} value={i}>{d}</option>)}
                    </Select>
                    <Input
                      type="time" value={s.startTime}
                      onChange={(e) => updateSchedule(s.id, { startTime: e.target.value })}
                      className="w-28"
                    />
                    <Input
                      type="time" value={s.endTime}
                      onChange={(e) => updateSchedule(s.id, { endTime: e.target.value })}
                      className="w-28"
                    />
                    <Select
                      value={s.shiftLabel}
                      onChange={(e) => updateSchedule(s.id, { shiftLabel: e.target.value })}
                      className="w-32"
                    >
                      <option value="Manana">Mañana</option>
                      <option value="Tarde">Tarde</option>
                      <option value="Noche">Noche</option>
                    </Select>
                    <Button variant="ghost" size="icon" onClick={() => deleteSchedule(s.id)}>
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                ))}
                <Button variant="outline" size="sm" onClick={() => addSchedule(doc.id)}>
                  <Plus className="h-4 w-4" /> Agregar turno
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Excepciones / Feriados */}
      <div className="space-y-4">
        <h2 className="text-lg font-semibold">Feriados y excepciones</h2>
        <Card>
          <CardContent className="pt-6">
            <div className="flex flex-wrap items-end gap-3">
              <div className="space-y-1.5">
                <Label>Fecha</Label>
                <Input type="date" value={newExc.date} onChange={(e) => setNewExc({ ...newExc, date: e.target.value })} className="w-44" />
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
                <Label>Doctor (opcional)</Label>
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
              <Button onClick={addException}><Plus className="h-4 w-4" /> Agregar</Button>
            </div>
          </CardContent>
        </Card>

        <div className="overflow-x-auto rounded-lg border bg-white">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Fecha</th>
                <th className="px-4 py-3">Tipo</th>
                <th className="px-4 py-3">Doctor</th>
                <th className="px-4 py-3">Horario</th>
                <th className="px-4 py-3">Motivo</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {exceptions.length === 0 && (
                <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-400">Sin excepciones.</td></tr>
              )}
              {exceptions.map((e) => (
                <tr key={e.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-medium">{e.date.slice(0, 10)}</td>
                  <td className="px-4 py-3">
                    <Badge variant={e.type === "HOLIDAY" ? "destructive" : e.type === "DAY_OFF" ? "secondary" : "default"}>
                      {e.type === "HOLIDAY" ? "Feriado" : e.type === "DAY_OFF" ? "Día libre" : "Turno especial"}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 text-slate-500">{e.doctor?.name ?? "Todos"}</td>
                  <td className="px-4 py-3 text-slate-500">
                    {e.startTime && e.endTime ? `${e.startTime} - ${e.endTime}` : "—"}
                  </td>
                  <td className="px-4 py-3 text-slate-500">{e.reason ?? "—"}</td>
                  <td className="px-4 py-3">
                    <Button variant="ghost" size="icon" onClick={() => deleteException(e.id)}>
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
