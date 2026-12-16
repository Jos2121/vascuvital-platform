// src/components/admin/schedules-view.tsx — Gestión de turnos + excepciones.
"use client";

import { useEffect, useState, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Trash2, Plus, CalendarOff, Clock, User, UserPlus, XCircle, Stethoscope, Save } from "lucide-react";

const DAYS_ES = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
const PRESET_COLORS = ["#2563eb", "#db2777", "#16a34a", "#d97706", "#7c3aed", "#0891b2", "#dc2626", "#475569"];

interface Doctor { id: string; name: string; colorHex: string | null; specialty: string | null; cmp: string | null; rne: string | null; slotDurationMin: number; schedules: Schedule[] }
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
  const [excPage, setExcPage] = useState(1);
  const [excTotal, setExcTotal] = useState(0);
  const EXC_PAGE_SIZE = 10;
  const excTotalPages = Math.max(1, Math.ceil(excTotal / EXC_PAGE_SIZE));

  // ── Modal: Añadir médico ──────────────────────────────────────────────
  const [doctorModalOpen, setDoctorModalOpen] = useState(false);
  const [doctorForm, setDoctorForm] = useState({ name: "", specialty: "", cmp: "", rne: "", slotDurationMin: "20", colorHex: PRESET_COLORS[0], bookingTemplateKey: "" });
  const [doctorError, setDoctorError] = useState<string | null>(null);
  const [doctorSaving, setDoctorSaving] = useState(false);

  // ── Modal: Agregar turno ──────────────────────────────────────────────
  const [scheduleModalOpen, setScheduleModalOpen] = useState(false);
  const [scheduleTargetDoctor, setScheduleTargetDoctor] = useState<Doctor | null>(null);
  const [scheduleForm, setScheduleForm] = useState({ dayOfWeek: "1", startTime: "09:00", endTime: "13:00", shiftLabel: "Manana" });
  const [scheduleError, setScheduleError] = useState<string | null>(null);
  const [scheduleSaving, setScheduleSaving] = useState(false);

  // ── Modal: Agregar excepción ──────────────────────────────────────────
  const [excModalOpen, setExcModalOpen] = useState(false);
  const [excForm, setExcForm] = useState({ date: "", type: "HOLIDAY", doctorId: "", reason: "", startTime: "", endTime: "" });
  const [excError, setExcError] = useState<string | null>(null);
  const [excSaving, setExcSaving] = useState(false);

  const load = useCallback(async () => {
    const [dRes, eRes] = await Promise.all([
      fetch("/api/admin/doctors"),
      fetch(`/api/admin/exceptions?page=${excPage}`),
    ]);
    setDoctors((await dRes.json()).doctors ?? []);
    const eData = await eRes.json();
    setExceptions(eData.exceptions ?? []);
    setExcTotal(eData.total ?? 0);
  }, [excPage]);

  useEffect(() => { load(); }, [load]);

  // ── Schedules: actualizar / borrar ───────────────────────────────────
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

  // ── Modal: Agregar turno ─────────────────────────────────────────────
  function openScheduleModal(doctor: Doctor) {
    setScheduleTargetDoctor(doctor);
    setScheduleForm({ dayOfWeek: "1", startTime: "09:00", endTime: "13:00", shiftLabel: "Manana" });
    setScheduleError(null);
    setScheduleModalOpen(true);
  }

  async function saveSchedule() {
    if (!scheduleTargetDoctor) return;
    if (scheduleForm.startTime >= scheduleForm.endTime) {
      setScheduleError("La hora de fin debe ser mayor que la de inicio.");
      return;
    }
    setScheduleSaving(true);
    setScheduleError(null);
    const res = await fetch("/api/admin/schedules", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        doctorId: scheduleTargetDoctor.id,
        dayOfWeek: Number(scheduleForm.dayOfWeek),
        startTime: scheduleForm.startTime,
        endTime: scheduleForm.endTime,
        shiftLabel: scheduleForm.shiftLabel,
      }),
    });
    setScheduleSaving(false);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setScheduleError(data.message ?? "Error al crear el turno.");
      return;
    }
    setScheduleModalOpen(false);
    load();
  }

  // ── Modal: Añadir médico ──────────────────────────────────────────────
  function openDoctorModal() {
    setDoctorForm({ name: "", specialty: "", cmp: "", rne: "", slotDurationMin: "20", colorHex: PRESET_COLORS[0], bookingTemplateKey: "" });
    setDoctorError(null);
    setDoctorModalOpen(true);
  }

  async function saveDoctor() {
    if (!doctorForm.name.trim()) {
      setDoctorError("El nombre del médico es obligatorio.");
      return;
    }
    const slot = Number(doctorForm.slotDurationMin);
    if (!Number.isInteger(slot) || slot < 5 || slot > 120) {
      setDoctorError("La duración del slot debe ser entre 5 y 120 minutos.");
      return;
    }
    setDoctorSaving(true);
    setDoctorError(null);
    const res = await fetch("/api/admin/doctors", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: doctorForm.name.trim(),
        specialty: doctorForm.specialty.trim() || null,
        cmp: doctorForm.cmp.trim() || null,
        rne: doctorForm.rne.trim() || null,
        slotDurationMin: slot,
        colorHex: doctorForm.colorHex || null,
        bookingTemplateKey: doctorForm.bookingTemplateKey.trim() || null,
      }),
    });
    setDoctorSaving(false);
    if (res.status === 409) {
      const data = await res.json();
      setDoctorError(data.message ?? "Ya existe un médico con ese slug.");
      return;
    }
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setDoctorError(data.message ?? "Error al crear el médico.");
      return;
    }
    setDoctorModalOpen(false);
    load();
  }

  // ── Modal: Agregar excepción ─────────────────────────────────────────
  function openExcModal() {
    setExcForm({ date: "", type: "HOLIDAY", doctorId: "", reason: "", startTime: "", endTime: "" });
    setExcError(null);
    setExcModalOpen(true);
  }

  async function saveException() {
    if (!excForm.date) {
      setExcError("La fecha es obligatoria.");
      return;
    }
    if (excForm.type === "CUSTOM_SHIFT" && (!excForm.startTime || !excForm.endTime)) {
      setExcError("Los turnos especiales requieren hora de inicio y fin.");
      return;
    }
    setExcSaving(true);
    setExcError(null);
    const body: Record<string, unknown> = {
      date: excForm.date,
      type: excForm.type,
      doctorId: excForm.doctorId || null,
      reason: excForm.reason || null,
    };
    if (excForm.type === "CUSTOM_SHIFT") {
      body.startTime = excForm.startTime || null;
      body.endTime = excForm.endTime || null;
    }
    const res = await fetch("/api/admin/exceptions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    setExcSaving(false);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setExcError(data.message ?? "Error al crear la excepción.");
      return;
    }
    setExcModalOpen(false);
    setExcPage(1);
    load();
  }

  async function deleteException(id: string) {
    await fetch(`/api/admin/exceptions/${id}`, { method: "DELETE" });
    setExcPage(1);
    load();
  }

  return (
    <div className="space-y-8">
      {/* ── Turnos semanales por doctor ─────────────────────────────────── */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Clock className="h-5 w-5 text-slate-400" />
            <h2 className="text-lg font-semibold text-slate-900">Turnos semanales</h2>
          </div>
          <Button onClick={openDoctorModal} size="sm" className="gap-1.5">
            <UserPlus className="h-4 w-4" /> Añadir médico
          </Button>
        </div>

        {doctors.length === 0 && (
          <Card>
            <CardContent className="py-10 text-center text-sm text-slate-400">
              No hay médicos registrados. Usa “Añadir médico” para crear el primero.
            </CardContent>
          </Card>
        )}

        <div className="grid gap-4 lg:grid-cols-2">
          {doctors.map((doc) => (
            <Card key={doc.id}>
              <CardHeader>
                <CardTitle className="flex items-center gap-2.5 text-base">
                  <span className="h-3.5 w-3.5 rounded-full ring-2 ring-slate-100" style={{ background: doc.colorHex ?? "#2563eb" }} />
                  {doc.name}
                  {doc.specialty && <span className="text-xs font-normal text-slate-400">· {doc.specialty}</span>}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {doc.schedules.length === 0 && (
                    <p className="py-3 text-center text-xs text-slate-400">Sin turnos. Pulsa “Agregar turno” para crear uno.</p>
                  )}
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
                  <Button variant="outline" size="sm" onClick={() => openScheduleModal(doc)} className="mt-2 gap-1.5">
                    <Plus className="h-4 w-4" /> Agregar turno
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>

      {/* ── Feriados y excepciones ──────────────────────────────────────── */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CalendarOff className="h-5 w-5 text-slate-400" />
            <h2 className="text-lg font-semibold text-slate-900">Feriados y excepciones</h2>
          </div>
          <Button onClick={openExcModal} size="sm" className="gap-1.5">
            <Plus className="h-4 w-4" /> Agregar
          </Button>
        </div>

        {/* Tabla de excepciones */}
        <div className="overflow-hidden rounded-2xl border border-slate-200/70 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04),0_10px_30px_-18px_rgba(15,23,42,0.18)]">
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
                  <tr><td colSpan={6} className="px-5 py-12 text-center text-slate-400">Sin excepciones. Pulsa “Agregar” para crear una.</td></tr>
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

        {/* Paginación de excepciones */}
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm text-slate-500">
            {`${excTotal} excepción${excTotal === 1 ? "" : "es"} · página ${excPage} de ${excTotalPages}`}
          </p>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => setExcPage((p) => Math.max(1, p - 1))} disabled={excPage <= 1}>
              Anterior
            </Button>
            <Button variant="outline" size="sm" onClick={() => setExcPage((p) => Math.min(excTotalPages, p + 1))} disabled={excPage >= excTotalPages}>
              Siguiente
            </Button>
          </div>
        </div>
      </div>

      {/* ── Modal: Añadir médico ────────────────────────────────────────── */}
      <Dialog open={doctorModalOpen} onOpenChange={(o) => !o && setDoctorModalOpen(false)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <UserPlus className="h-4 w-4" /> Añadir médico
            </DialogTitle>
            <DialogDescription>Registra un nuevo médico en la plataforma. El slug se genera automáticamente.</DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Nombre completo <span className="text-destructive">*</span></Label>
              <Input
                value={doctorForm.name}
                onChange={(e) => setDoctorForm({ ...doctorForm, name: e.target.value })}
                placeholder="Ej. Dr. Juan Pérez"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Especialidad</Label>
                <Input
                  value={doctorForm.specialty}
                  onChange={(e) => setDoctorForm({ ...doctorForm, specialty: e.target.value })}
                  placeholder="Ej. Cirugía Cardiovascular"
                />
              </div>
              <div className="space-y-2">
                <Label>Duración de slot (min)</Label>
                <Input
                  type="number"
                  min={5}
                  max={120}
                  value={doctorForm.slotDurationMin}
                  onChange={(e) => setDoctorForm({ ...doctorForm, slotDurationMin: e.target.value })}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>CMP <span className="text-xs font-normal text-slate-400">(Colegio Médico)</span></Label>
                <Input
                  value={doctorForm.cmp}
                  onChange={(e) => setDoctorForm({ ...doctorForm, cmp: e.target.value })}
                  placeholder="Ej. 40023"
                />
              </div>
              <div className="space-y-2">
                <Label>RNE <span className="text-xs font-normal text-slate-400">(Registro Nacional de Especialistas)</span></Label>
                <Input
                  value={doctorForm.rne}
                  onChange={(e) => setDoctorForm({ ...doctorForm, rne: e.target.value })}
                  placeholder="Ej. 23606"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label>Color identificador</Label>
              <div className="flex flex-wrap items-center gap-2">
                {PRESET_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setDoctorForm({ ...doctorForm, colorHex: c })}
                    className={`h-8 w-8 rounded-full ring-2 transition ${doctorForm.colorHex === c ? "ring-slate-900 ring-offset-2" : "ring-slate-200"}`}
                    style={{ background: c }}
                    aria-label={`Color ${c}`}
                  />
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <Label className="flex items-center gap-1.5"><Stethoscope className="h-3.5 w-3.5 text-slate-400" /> Clave de plantilla de reserva</Label>
              <Input
                value={doctorForm.bookingTemplateKey}
                onChange={(e) => setDoctorForm({ ...doctorForm, bookingTemplateKey: e.target.value })}
                placeholder="Opcional — clave del KnowledgeItem de indicaciones"
              />
              <p className="text-xs text-slate-400">Se usa para enviar indicaciones al confirmar la cita del médico.</p>
            </div>

            {doctorError && (
              <p className="flex items-center gap-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-destructive">
                <XCircle className="h-4 w-4 shrink-0" /> {doctorError}
              </p>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setDoctorModalOpen(false)} disabled={doctorSaving}>Cancelar</Button>
            <Button onClick={saveDoctor} disabled={doctorSaving} className="gap-1.5">
              <Save className="h-3.5 w-3.5" /> {doctorSaving ? "Guardando…" : "Crear médico"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Modal: Agregar turno ─────────────────────────────────────────── */}
      <Dialog open={scheduleModalOpen} onOpenChange={(o) => !o && setScheduleModalOpen(false)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Clock className="h-4 w-4" /> Agregar turno
            </DialogTitle>
            <DialogDescription>
              {scheduleTargetDoctor && (
                <>Nuevo turno para <span className="font-semibold">{scheduleTargetDoctor.name}</span>.</>
              )}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Día de la semana</Label>
              <Select value={scheduleForm.dayOfWeek} onChange={(e) => setScheduleForm({ ...scheduleForm, dayOfWeek: e.target.value })}>
                {DAYS_ES.map((d, i) => <option key={i} value={i}>{d}</option>)}
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Hora de inicio</Label>
                <Input type="time" value={scheduleForm.startTime} onChange={(e) => setScheduleForm({ ...scheduleForm, startTime: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>Hora de fin</Label>
                <Input type="time" value={scheduleForm.endTime} onChange={(e) => setScheduleForm({ ...scheduleForm, endTime: e.target.value })} />
              </div>
            </div>

            <div className="space-y-2">
              <Label>Turno</Label>
              <Select value={scheduleForm.shiftLabel} onChange={(e) => setScheduleForm({ ...scheduleForm, shiftLabel: e.target.value })}>
                <option value="Manana">Mañana</option>
                <option value="Tarde">Tarde</option>
                <option value="Noche">Noche</option>
              </Select>
            </div>

            {scheduleError && (
              <p className="flex items-center gap-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-destructive">
                <XCircle className="h-4 w-4 shrink-0" /> {scheduleError}
              </p>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setScheduleModalOpen(false)} disabled={scheduleSaving}>Cancelar</Button>
            <Button onClick={saveSchedule} disabled={scheduleSaving} className="gap-1.5">
              <Save className="h-3.5 w-3.5" /> {scheduleSaving ? "Guardando…" : "Crear turno"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Modal: Agregar excepción ───────────────────────────────────── */}
      <Dialog open={excModalOpen} onOpenChange={(o) => !o && setExcModalOpen(false)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CalendarOff className="h-4 w-4" /> Agregar excepción
            </DialogTitle>
            <DialogDescription>Registra un feriado, día libre o turno especial.</DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Fecha <span className="text-destructive">*</span></Label>
                <Input type="date" value={excForm.date} onChange={(e) => setExcForm({ ...excForm, date: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>Tipo</Label>
                <Select value={excForm.type} onChange={(e) => setExcForm({ ...excForm, type: e.target.value })}>
                  <option value="HOLIDAY">Feriado</option>
                  <option value="DAY_OFF">Día libre</option>
                  <option value="CUSTOM_SHIFT">Turno especial</option>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <Label>Doctor</Label>
              <Select value={excForm.doctorId} onChange={(e) => setExcForm({ ...excForm, doctorId: e.target.value })}>
                <option value="">Todo el consultorio</option>
                {doctors.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </Select>
            </div>

            {excForm.type === "CUSTOM_SHIFT" && (
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label>Hora de inicio</Label>
                  <Input type="time" value={excForm.startTime} onChange={(e) => setExcForm({ ...excForm, startTime: e.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label>Hora de fin</Label>
                  <Input type="time" value={excForm.endTime} onChange={(e) => setExcForm({ ...excForm, endTime: e.target.value })} />
                </div>
              </div>
            )}

            <div className="space-y-2">
              <Label>Motivo</Label>
              <Input value={excForm.reason} onChange={(e) => setExcForm({ ...excForm, reason: e.target.value })} placeholder="Opcional — ej. Fiestas Patrias" />
            </div>

            {excError && (
              <p className="flex items-center gap-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-destructive">
                <XCircle className="h-4 w-4 shrink-0" /> {excError}
              </p>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setExcModalOpen(false)} disabled={excSaving}>Cancelar</Button>
            <Button onClick={saveException} disabled={excSaving} className="gap-1.5">
              <Save className="h-3.5 w-3.5" /> {excSaving ? "Guardando…" : "Crear excepción"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
