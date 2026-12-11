// src/components/admin/calendar-view.tsx
"use client";

import "@fullcalendar/react/skeleton.css";
import { useEffect, useRef, useState, useCallback, type ComponentProps } from "react";
import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/react/daygrid";
import timeGridPlugin from "@fullcalendar/react/timegrid";
import interactionPlugin from "@fullcalendar/react/interaction";
import type { CalendarApi, EventClickInfo, EventDropInfo, DateSelectInfo } from "@fullcalendar/react";
import esLocale from "@fullcalendar/react/locales/es";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

type CalendarRef = { getApi: () => CalendarApi };

interface Doctor { id: string; name: string; colorHex: string | null; }
interface Patient { id: string; fullName: string | null; waId: string; }

interface AppointmentEvent {
  id: string;
  title: string;
  start: string;
  end: string;
  backgroundColor?: string;
  borderColor?: string;
  extendedProps: {
    doctorId: string;
    doctorName: string;
    patientId: string;
    patientName: string;
    status: string;
    notes: string | null;
  };
}

const STATUS_COLORS: Record<string, string> = {
  CONFIRMED: "#2563eb",
  COMPLETED: "#16a34a",
  CANCELLED: "#dc2626",
  NO_SHOW: "#d97706",
};

export function CalendarView() {
  const calendarRef = useRef<CalendarRef | null>(null);
  const setCalendarRef = (el: unknown) => { calendarRef.current = el as CalendarRef | null; };
  const [doctorId, setDoctorId] = useState<string>("");
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [events, setEvents] = useState<AppointmentEvent[]>([]);
  const [patients, setPatients] = useState<Patient[]>([]);

  const [modalOpen, setModalOpen] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState<{ date: string; time: string } | null>(null);
  const [form, setForm] = useState({ patientId: "", doctorId: "", notes: "" });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Modal de detalle (click en evento)
  const [detailEvent, setDetailEvent] = useState<AppointmentEvent | null>(null);

  const loadDoctors = useCallback(async () => {
    const res = await fetch("/api/admin/doctors");
    const data = await res.json();
    setDoctors(data.doctors ?? []);
  }, []);

  const loadPatients = useCallback(async () => {
    const res = await fetch("/api/admin/patients");
    const data = await res.json();
    setPatients(data.patients ?? []);
  }, []);

  const fetchEvents = useCallback(async (info: { start: Date; end: Date }) => {
    const startStr = info.start.toISOString().slice(0, 10);
    const endStr = info.end.toISOString().slice(0, 10);
    const params = new URLSearchParams({ start: startStr, end: endStr });
    if (doctorId) params.set("doctor_id", doctorId);
    const res = await fetch(`/api/admin/appointments?${params}`);
    const data = await res.json();
    const appts = (data.appointments ?? []) as Array<{
      id: string; startAt: string; endAt: string; status: string; notes: string | null;
      doctor: { id: string; name: string; colorHex: string | null };
      patient: { id: string; fullName: string | null; waId: string };
    }>;
    setEvents(
      appts.map((a) => ({
        id: a.id,
        title: `${a.patient.fullName ?? a.patient.waId} — ${a.doctor.name}`,
        start: a.startAt,
        end: a.endAt,
        backgroundColor: STATUS_COLORS[a.status] ?? "#2563eb",
        borderColor: STATUS_COLORS[a.status] ?? "#2563eb",
        extendedProps: {
          doctorId: a.doctor.id,
          doctorName: a.doctor.name,
          patientId: a.patient.id,
          patientName: a.patient.fullName ?? a.patient.waId,
          status: a.status,
          notes: a.notes,
        },
      })),
    );
  }, [doctorId]);

  useEffect(() => {
    loadDoctors();
    loadPatients();
  }, [loadDoctors, loadPatients]);

  // Refetch cuando cambia el filtro de doctor.
  useEffect(() => {
    const cal = calendarRef.current?.getApi();
    if (cal) {
      const now = cal.view.currentStart;
      const end = cal.view.currentEnd;
      fetchEvents({ start: now, end });
    }
  }, [doctorId, fetchEvents]);

  const calendarOptions: ComponentProps<typeof FullCalendar> = {
    plugins: [dayGridPlugin, timeGridPlugin, interactionPlugin],
    initialView: "timeGridWeek",
    locale: esLocale,
    timeZone: "America/Lima",
    headerToolbar: {
      left: "prev,next today",
      center: "title",
      right: "dayGridMonth,timeGridWeek,timeGridDay",
    },
    slotMinTime: "07:00:00",
    slotMaxTime: "22:00:00",
    slotDuration: "00:20:00",
    height: "auto",
    nowIndicator: true,
    editable: true,
    selectable: true,
    eventTimeFormat: { hour: "2-digit", minute: "2-digit", hour12: false },
    events: events,
    datesSet: (info) => fetchEvents({ start: info.start, end: info.end }),
    eventClick: (info: EventClickInfo) => {
      const ev = info.event;
      setDetailEvent({
        id: ev.id,
        title: ev.title,
        start: ev.startStr,
        end: ev.endStr,
        extendedProps: ev.extendedProps as AppointmentEvent["extendedProps"],
      } as AppointmentEvent);
    },
    select: (info: DateSelectInfo) => {
      const date = info.startStr.slice(0, 10);
      const time = info.startStr.slice(11, 16);
      setSelectedSlot({ date, time });
      setForm({ patientId: "", doctorId: doctorId, notes: "" });
      setError(null);
      setModalOpen(true);
    },
    eventDrop: async (info: EventDropInfo) => {
      const id = info.event.id;
      const date = info.event.startStr.slice(0, 10);
      const time = info.event.startStr.slice(11, 16);
      const res = await fetch(`/api/admin/appointments/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date, startTime: time, status: "CONFIRMED" }),
      });
      if (res.status === 409) {
        const data = await res.json();
        alert(`No se pudo mover: ${data.message}`);
        info.revert();
      } else if (!res.ok) {
        alert("Error al mover la cita.");
        info.revert();
      }
    },
  };

  async function createAppointment() {
    if (!form.patientId || !form.doctorId || !selectedSlot) {
      setError("Selecciona paciente y doctor.");
      return;
    }
    setSaving(true);
    setError(null);
    const res = await fetch("/api/admin/appointments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        patientId: form.patientId,
        doctorId: form.doctorId,
        date: selectedSlot.date,
        startTime: selectedSlot.time,
        notes: form.notes || undefined,
      }),
    });
    setSaving(false);
    if (res.status === 409) {
      const data = await res.json();
      setError(data.message ?? "Conflicto de horario.");
      return;
    }
    if (!res.ok) {
      setError("Error al crear la cita.");
      return;
    }
    setModalOpen(false);
    calendarRef.current?.getApi().refetchEvents();
  }

  async function changeStatus(id: string, status: string) {
    await fetch(`/api/admin/appointments/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    setDetailEvent(null);
    calendarRef.current?.getApi().refetchEvents();
  }

  async function cancelAppointment(id: string) {
    await fetch(`/api/admin/appointments/${id}`, { method: "DELETE" });
    setDetailEvent(null);
    calendarRef.current?.getApi().refetchEvents();
  }

  return (
    <div className="space-y-4">
      {/* Filtro por doctor */}
      <div className="flex items-end gap-3">
        <div className="w-64">
          <Label className="mb-1.5 block">Filtrar por doctor</Label>
          <Select value={doctorId} onChange={(e) => setDoctorId(e.target.value)}>
            <option value="">Todos los doctores</option>
            {doctors.map((d) => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
          </Select>
        </div>
      </div>

      <div className="rounded-lg border bg-white p-2">
        <FullCalendar ref={setCalendarRef} {...calendarOptions} />
      </div>

      {/* Modal crear cita */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              Nueva cita — {selectedSlot?.date} {selectedSlot?.time}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Paciente</Label>
              <Select value={form.patientId} onChange={(e) => setForm({ ...form, patientId: e.target.value })}>
                <option value="">Seleccionar paciente…</option>
                {patients.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.fullName ?? p.waId}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Doctor</Label>
              <Select
                value={form.doctorId}
                onChange={(e) => setForm({ ...form, doctorId: e.target.value })}
              >
                <option value="">Seleccionar doctor…</option>
                {doctors.map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Notas</Label>
              <Input
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                placeholder="Opcional"
              />
            </div>
            {error && <p className="text-sm text-destructive">{error}</p>}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setModalOpen(false)}>Cancelar</Button>
            <Button onClick={createAppointment} disabled={saving}>
              {saving ? "Guardando…" : "Crear cita"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal detalle cita */}
      <Dialog open={!!detailEvent} onOpenChange={(o) => !o && setDetailEvent(null)}>
        {detailEvent && (
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Detalle de cita</DialogTitle>
            </DialogHeader>
            <div className="space-y-2 text-sm">
              <p><span className="font-medium">Paciente:</span> {detailEvent.extendedProps.patientName}</p>
              <p><span className="font-medium">Doctor:</span> {detailEvent.extendedProps.doctorName}</p>
              <p>
                <span className="font-medium">Inicio:</span>{" "}
                {new Date(detailEvent.start).toLocaleString("es-PE", { timeZone: "America/Lima" })}
              </p>
              <p>
                <span className="font-medium">Estado:</span>{" "}
                <Badge
                  variant={
                    detailEvent.extendedProps.status === "CONFIRMED" ? "default"
                    : detailEvent.extendedProps.status === "COMPLETED" ? "success"
                    : detailEvent.extendedProps.status === "CANCELLED" ? "destructive"
                    : "secondary"
                  }
                >
                  {detailEvent.extendedProps.status}
                </Badge>
              </p>
              {detailEvent.extendedProps.notes && (
                <p><span className="font-medium">Notas:</span> {detailEvent.extendedProps.notes}</p>
              )}
            </div>
            <DialogFooter className="flex-wrap">
              <Button variant="outline" size="sm" onClick={() => changeStatus(detailEvent.id, "COMPLETED")}>
                Completar
              </Button>
              <Button variant="outline" size="sm" onClick={() => changeStatus(detailEvent.id, "NO_SHOW")}>
                No asistió
              </Button>
              <Button variant="destructive" size="sm" onClick={() => cancelAppointment(detailEvent.id)}>
                Cancelar cita
              </Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}
