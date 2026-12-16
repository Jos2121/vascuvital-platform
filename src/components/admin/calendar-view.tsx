// src/components/admin/calendar-view.tsx
"use client";

import "@fullcalendar/react/skeleton.css";
import "@fullcalendar/react/themes/breezy/theme.css";
import { useEffect, useRef, useState, useCallback, type ComponentProps } from "react";
import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/react/daygrid";
import timeGridPlugin from "@fullcalendar/react/timegrid";
import interactionPlugin from "@fullcalendar/react/interaction";
import breezyTheme from "@fullcalendar/react/themes/breezy";
import type { CalendarApi, EventClickInfo, EventDropInfo, DateSelectInfo } from "@fullcalendar/react";
import esLocale from "@fullcalendar/react/locales/es";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/admin/page-header";
import {
  CalendarDays,
  CalendarPlus,
  Check,
  CheckCircle2,
  XCircle,
  Filter,
  User,
  UserPlus,
  Stethoscope,
  StickyNote,
  Clock,
  Pencil,
  Trash2,
  Save,
  Send,
  Loader2,
  Search,
  ChevronDown,
} from "lucide-react";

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
  CONFIRMED: "#0d9488",
  COMPLETED: "#16a34a",
  CANCELLED: "#dc2626",
  NO_SHOW: "#d97706",
};

const STATUS_LABEL: Record<string, string> = {
  CONFIRMED: "Confirmada",
  COMPLETED: "Completada",
  CANCELLED: "Cancelada",
  NO_SHOW: "No asistió",
};

const STATUS_VARIANT: Record<string, "default" | "success" | "destructive" | "secondary"> = {
  CONFIRMED: "default",
  COMPLETED: "success",
  CANCELLED: "destructive",
  NO_SHOW: "secondary",
};

const LEGEND = [
  { color: "#0d9488", label: "Confirmada" },
  { color: "#16a34a", label: "Completada" },
  { color: "#dc2626", label: "Cancelada" },
  { color: "#d97706", label: "No asistió" },
];

/** Fecha "YYYY-MM-DD" de hoy en America/Lima. */
function todayKey(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "America/Lima" });
}

/** Fecha "YYYY-MM-DD" (Lima) de un ISO. */
function limaDateKey(iso: string): string {
  return new Date(iso).toLocaleDateString("en-CA", { timeZone: "America/Lima" });
}

export function CalendarView() {
  const calendarRef = useRef<CalendarRef | null>(null);
  const setCalendarRef = (el: unknown) => { calendarRef.current = el as CalendarRef | null; };
  const [doctorId, setDoctorId] = useState<string>("");
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [events, setEvents] = useState<AppointmentEvent[]>([]);
  const [patients, setPatients] = useState<Patient[]>([]);

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({ patientId: "", doctorId: "", notes: "", date: "", time: "" });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Buscador de paciente (modal crear)
  const [patientQuery, setPatientQuery] = useState("");
  const [patientResults, setPatientResults] = useState<Patient[]>([]);
  const [patientSearchLoading, setPatientSearchLoading] = useState(false);
  const [patientDropdownOpen, setPatientDropdownOpen] = useState(false);
  // "create" o "edit": indica a qué formulario va el paciente seleccionado.
  const [pickerTarget, setPickerTarget] = useState<"create" | "edit">("create");
  const patientSearchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Modal de nuevo paciente (desde el calendario)
  const [newPatientOpen, setNewPatientOpen] = useState(false);
  const [newPatientForm, setNewPatientForm] = useState({ waId: "", fullName: "", whatsappName: "" });
  const [newPatientError, setNewPatientError] = useState<string | null>(null);
  const [newPatientSaving, setNewPatientSaving] = useState(false);

  // Modal de detalle (click en evento)
  const [detailEvent, setDetailEvent] = useState<AppointmentEvent | null>(null);

  // Modo edición dentro del modal de detalle
  const [editMode, setEditMode] = useState(false);
  const [editForm, setEditForm] = useState({ patientId: "", doctorId: "", date: "", time: "", status: "CONFIRMED", notes: "" });
  const [editError, setEditError] = useState<string | null>(null);
  const [editSaving, setEditSaving] = useState(false);

  // Confirmación de eliminación
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Recordatorio (botón directo en el modal, sin extensión)
  // Solo se muestra en móvil (donde no se puede usar la extensión).
  // En PC se usa la extensión de navegador.
  const [isMobile, setIsMobile] = useState(false);
  const [reminderLoading, setReminderLoading] = useState(false);
  const [reminderTemplates, setReminderTemplates] = useState<{ id: string; name: string }[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>("");

  // Detectar si es móvil (una vez al montar el componente).
  useEffect(() => {
    const check = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent) ||
      (window.matchMedia && window.matchMedia("(max-width: 768px)").matches);
    setIsMobile(check);
  }, []);

  const loadDoctors = useCallback(async () => {
    const res = await fetch("/api/admin/doctors");
    const data = await res.json();
    setDoctors(data.doctors ?? []);
  }, []);

  const loadPatients = useCallback(async (query: string) => {
    setPatientSearchLoading(true);
    const params = new URLSearchParams();
    if (query) params.set("q", query);
    params.set("page", "1");
    const res = await fetch(`/api/admin/patients?${params}`);
    const data = await res.json();
    setPatientResults(data.patients ?? []);
    setPatientSearchLoading(false);
  }, []);

  // Búsqueda con debounce para el picker de paciente.
  function onPatientSearch(query: string) {
    setPatientQuery(query);
    if (patientSearchTimer.current) clearTimeout(patientSearchTimer.current);
    patientSearchTimer.current = setTimeout(() => loadPatients(query), 250);
  }

  // Abre el dropdown y carga resultados iniciales si está vacío.
  function openPatientDropdown(target: "create" | "edit") {
    setPickerTarget(target);
    setPatientDropdownOpen(true);
    if (patientResults.length === 0) loadPatients("");
  }

  // Selecciona un paciente del dropdown (según el formulario activo).
  function selectPatient(p: Patient) {
    if (pickerTarget === "edit") {
      setEditForm({ ...editForm, patientId: p.id });
    } else {
      setForm({ ...form, patientId: p.id });
    }
    setPatientQuery(p.fullName ?? p.waId);
    setPatientDropdownOpen(false);
  }

  useEffect(() => {
    loadDoctors();
    loadPatients("");
  }, [loadDoctors, loadPatients]);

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
        backgroundColor: STATUS_COLORS[a.status] ?? "#0d9488",
        borderColor: STATUS_COLORS[a.status] ?? "#0d9488",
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
    loadPatients("");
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

  function openCreate(date: string, time: string) {
    setForm({ patientId: "", doctorId: doctorId, notes: "", date, time });
    setPatientQuery("");
    setPatientResults([]);
    setPatientDropdownOpen(false);
    setError(null);
    setModalOpen(true);
  }

  const calendarOptions: ComponentProps<typeof FullCalendar> = {
    plugins: [dayGridPlugin, timeGridPlugin, interactionPlugin, breezyTheme],
    initialView: "dayGridMonth",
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
    dayMaxEvents: true,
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
      openCreate(date, time);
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

  // ── Estadísticas de hoy (calculadas de los eventos cargados en vista) ───────
  const tKey = todayKey();
  const todays = events.filter((e) => limaDateKey(e.start) === tKey);
  const stats = {
    total: todays.length,
    confirmed: todays.filter((e) => e.extendedProps.status === "CONFIRMED").length,
    completed: todays.filter((e) => e.extendedProps.status === "COMPLETED").length,
    cancelled: todays.filter((e) => e.extendedProps.status === "CANCELLED" || e.extendedProps.status === "NO_SHOW").length,
  };

  const STAT_CARDS = [
    { key: "total", label: "Citas hoy", value: stats.total, icon: CalendarDays, accent: "text-emerald-600", chip: "bg-emerald-50 ring-emerald-100" },
    { key: "confirmed", label: "Confirmadas", value: stats.confirmed, icon: Check, accent: "text-emerald-600", chip: "bg-emerald-50 ring-emerald-100" },
    { key: "completed", label: "Completadas", value: stats.completed, icon: CheckCircle2, accent: "text-emerald-600", chip: "bg-emerald-50 ring-emerald-100" },
    { key: "cancelled", label: "Canceladas", value: stats.cancelled, icon: XCircle, accent: "text-red-600", chip: "bg-red-50 ring-red-100" },
  ] as const;

  // Doctor del evento detalle (para mostrar su color)
  const detailDoctorColor = detailEvent
    ? doctors.find((d) => d.id === detailEvent.extendedProps.doctorId)?.colorHex ?? STATUS_COLORS[detailEvent.extendedProps.status]
    : undefined;

  async function createAppointment() {
    if (!form.patientId || !form.doctorId || !form.date || !form.time) {
      setError("Selecciona paciente, doctor, fecha y hora.");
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
        date: form.date,
        startTime: form.time,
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

  // Crear paciente nuevo desde el modal de cita y seleccionarlo automáticamente.
  async function createNewPatient() {
    if (!newPatientForm.waId.trim()) {
      setNewPatientError("El número de WhatsApp es obligatorio.");
      return;
    }
    setNewPatientSaving(true);
    setNewPatientError(null);
    const res = await fetch("/api/admin/patients", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        waId: newPatientForm.waId,
        fullName: newPatientForm.fullName || null,
        whatsappName: newPatientForm.whatsappName || null,
        attentionMode: "IA",
      }),
    });
    setNewPatientSaving(false);
    if (res.status === 409) {
      setNewPatientError("Ya existe un paciente con ese número de WhatsApp.");
      return;
    }
    if (!res.ok) {
      setNewPatientError("Error al crear el paciente.");
      return;
    }
    const data = await res.json();
    const created = data.patient as Patient;
    // Seleccionar el paciente recién creado en el formulario activo.
    if (pickerTarget === "edit") {
      setEditForm({ ...editForm, patientId: created.id });
    } else {
      setForm({ ...form, patientId: created.id });
    }
    setPatientQuery(created.fullName ?? created.waId);
    setPatientDropdownOpen(false);
    setNewPatientOpen(false);
    setNewPatientForm({ waId: "", fullName: "", whatsappName: "" });
    setNewPatientError(null);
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

  // ── Edición de cita (modal detalle) ──────────────────────────────────────
  /** Hora "HH:mm" (Lima) de un ISO. */
  function limaTimeKey(iso: string): string {
    return new Date(iso).toLocaleTimeString("en-CA", { timeZone: "America/Lima", hour: "2-digit", minute: "2-digit", hour12: false });
  }

  function openEditMode() {
    if (!detailEvent) return;
    setEditForm({
      patientId: detailEvent.extendedProps.patientId,
      doctorId: detailEvent.extendedProps.doctorId,
      date: limaDateKey(detailEvent.start),
      time: limaTimeKey(detailEvent.start),
      status: detailEvent.extendedProps.status,
      notes: detailEvent.extendedProps.notes ?? "",
    });
    setPatientQuery(detailEvent.extendedProps.patientName);
    setPatientResults([]);
    setPatientDropdownOpen(false);
    setEditError(null);
    setEditMode(true);
  }

  function closeEditMode() {
    setEditMode(false);
    setEditError(null);
  }

  async function saveEdit() {
    if (!detailEvent) return;
    if (!editForm.patientId || !editForm.doctorId || !editForm.date || !editForm.time) {
      setEditError("Selecciona paciente, doctor, fecha y hora.");
      return;
    }
    setEditSaving(true);
    setEditError(null);
    const res = await fetch(`/api/admin/appointments/${detailEvent.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        patientId: editForm.patientId,
        doctorId: editForm.doctorId,
        date: editForm.date,
        startTime: editForm.time,
        status: editForm.status,
        notes: editForm.notes || null,
      }),
    });
    setEditSaving(false);
    if (res.status === 409) {
      const data = await res.json();
      setEditError(data.message ?? "Conflicto de horario.");
      return;
    }
    if (!res.ok) {
      setEditError("Error al guardar los cambios.");
      return;
    }
    setEditMode(false);
    setDetailEvent(null);
    calendarRef.current?.getApi().refetchEvents();
  }

  // ── Eliminación física de cita ──────────────────────────────────────────
  async function deleteAppointment() {
    if (!detailEvent) return;
    setDeleting(true);
    const res = await fetch(`/api/admin/appointments/${detailEvent.id}`, { method: "DELETE" });
    setDeleting(false);
    if (!res.ok) {
      setConfirmDelete(false);
      alert("No se pudo eliminar la cita.");
      return;
    }
    setConfirmDelete(false);
    setDetailEvent(null);
    calendarRef.current?.getApi().refetchEvents();
  }

  // ── Recordatorio directo (sin extensión) ──────────────────────────────
  // Llama al endpoint /api/admin/appointments/[id]/reminder para obtener el
  // mensaje formateado y abre api.whatsapp.com/send?phone=...&text=...
  // que en PC abre WhatsApp Web y en móvil abre la app de WhatsApp.
  async function sendReminder() {
    if (!detailEvent) return;
    setReminderLoading(true);
    try {
      const params = selectedTemplateId ? `?templateId=${encodeURIComponent(selectedTemplateId)}` : "";
      const res = await fetch(`/api/admin/appointments/${detailEvent.id}/reminder${params}`);
      if (!res.ok) {
        alert("Error al generar el recordatorio.");
        return;
      }
      const data = await res.json();
      // Cargar las plantillas disponibles si no se han cargado.
      if (data.templates && reminderTemplates.length === 0) {
        setReminderTemplates(data.templates);
        setSelectedTemplateId(data.selectedTemplateId || data.templates[0]?.id || "");
      }
      // Abrir WhatsApp con el mensaje pre-cargado.
      const waUrl = `https://api.whatsapp.com/send?phone=${encodeURIComponent(data.patient.waId)}&text=${encodeURIComponent(data.message)}`;
      window.open(waUrl, "_blank");
    } catch (e) {
      alert("Error al generar el recordatorio.");
    } finally {
      setReminderLoading(false);
    }
  }

  // Cargar plantillas cuando se abre el modal de detalle.
  async function loadReminderTemplates() {
    if (!detailEvent || reminderTemplates.length > 0) return;
    try {
      const res = await fetch(`/api/admin/appointments/${detailEvent.id}/reminder`);
      if (!res.ok) return;
      const data = await res.json();
      if (data.templates) {
        setReminderTemplates(data.templates);
        setSelectedTemplateId(data.selectedTemplateId || data.templates[0]?.id || "");
      }
    } catch {}
  }

  return (
    <div className="space-y-6">
      {/* ── Encabezado ─────────────────────────────────────────────────────── */}
      <PageHeader
        icon={CalendarDays}
        title="Agenda"
        description="Calendario interactivo de citas — crea, mueve y gestiona consultas"
      >
        <Button onClick={() => openCreate(todayKey(), "09:00")} className="gap-2">
          <CalendarPlus className="h-4 w-4" /> Nueva cita
        </Button>
      </PageHeader>

      {/* ── Estadísticas del día ───────────────────────────────────────────── */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {STAT_CARDS.map((s) => {
          const Icon = s.icon;
          return (
            <div key={s.key} className="group flex items-center gap-3.5 rounded-2xl border border-slate-200/70 bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04),0_10px_30px_-18px_rgba(15,23,42,0.18)] transition-all hover:-translate-y-0.5 hover:shadow-[0_1px_3px_rgba(15,23,42,0.05),0_18px_40px_-20px_rgba(15,23,42,0.28)]">
              <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ring-1 transition-transform group-hover:scale-105 ${s.chip}`}>
                <Icon className={`h-5 w-5 ${s.accent}`} />
              </div>
              <div className="min-w-0">
                <p className="text-2xl font-bold leading-none text-slate-900">{s.value}</p>
                <p className="mt-1 truncate text-xs font-medium text-slate-500">{s.label}</p>
              </div>
            </div>
          );
        })}
      </div>

      {/* ── Toolbar: filtro + leyenda ──────────────────────────────────────── */}
      <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-slate-200/70 bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
            <Filter className="h-4 w-4" />
          </div>
          <div className="w-56">
            <Select value={doctorId} onChange={(e) => setDoctorId(e.target.value)}>
              <option value="">Todos los doctores</option>
              {doctors.map((d) => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </Select>
          </div>
        </div>

        <div className="ml-auto hidden flex-wrap items-center gap-x-5 gap-y-2 md:flex">
          {LEGEND.map((l) => (
            <div key={l.label} className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full ring-2 ring-white" style={{ background: l.color }} />
              <span className="text-xs font-medium text-slate-500">{l.label}</span>
            </div>
          ))}
        </div>
      </div>

      {/* ── Calendario ─────────────────────────────────────────────────────── */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/70 bg-white p-3 shadow-[0_1px_3px_rgba(15,23,42,0.04),0_10px_30px_-18px_rgba(15,23,42,0.18)] vascuvital-calendar">
        <FullCalendar ref={setCalendarRef} {...calendarOptions} />
      </div>

      {/* Estilos para reforzar las líneas/bordes del calendario en mes, semana y día.
          Sobreescribe el theme breezy (que tiene bordes muy sutiles). */}
      {/* eslint-disable-next-line @next/next/no-sync-scripts */}
      <style jsx global>{`
        .vascuvital-calendar .fc {
          --fc-border-color: #94a3b8 !important; /* slate-400 — bordes bien visibles */
          --fc-page-bg-color: #ffffff;
        }
        /* Bordes de celdas más marcados en todas las vistas */
        .vascuvital-calendar .fc .fc-scrollgrid,
        .vascuvital-calendar .fc .fc-scrollgrid table,
        .vascuvital-calendar .fc .fc-scrollgrid table th,
        .vascuvital-calendar .fc .fc-scrollgrid table td {
          border-color: var(--fc-border-color) !important;
          border-width: 1px !important;
        }
        .vascuvital-calendar .fc .fc-col-header-cell {
          border-color: var(--fc-border-color) !important;
          background: #f1f5f9 !important; /* slate-100 */
        }
        .vascuvital-calendar .fc .fc-daygrid-day {
          border-color: var(--fc-border-color) !important;
        }
        /* Líneas horarias MÁS visibles en vista semana/día (slots de tiempo) */
        .vascuvital-calendar .fc .fc-timegrid-slot,
        .vascuvital-calendar .fc .fc-timegrid-slot-lane {
          border-color: #cbd5e1 !important; /* slate-300 */
          border-top-width: 1px !important;
          border-top-style: solid !important;
        }
        /* Líneas horarias marcadas (cada hora) — refuerzo adicional */
        .vascuvital-calendar .fc .fc-timegrid-slot[data-time]:not([data-time*=":00"]) {
          border-color: #e2e8f0 !important; /* slate-200 — más sutil para los :20 :40 */
        }
        .vascuvital-calendar .fc .fc-timegrid-slot[data-time$=":00:00"] {
          border-color: #94a3b8 !important; /* slate-400 — borde más fuerte en las horas en punto */
          border-top-width: 1.5px !important;
        }
        /* Líneas verticales entre columnas de días (semana/día) */
        .vascuvital-calendar .fc .fc-timegrid-col,
        .vascuvital-calendar .fc .fc-timegrid-col-frame {
          border-color: var(--fc-border-color) !important;
          border-left-width: 1px !important;
        }
        /* Borde izquierdo del eje horario (columna de horas) */
        .vascuvital-calendar .fc .fc-timegrid-axis {
          border-color: var(--fc-border-color) !important;
        }
        .vascuvital-calendar .fc .fc-timegrid-axis-frame {
          border-color: var(--fc-border-color) !important;
        }
        /* Línea separadora entre el header y el cuerpo más marcada */
        .vascuvital-calendar .fc .fc-scrollgrid-section-header > th {
          border-color: var(--fc-border-color) !important;
          border-bottom-width: 2px !important;
        }
        /* Resaltar el día actual */
        .vascuvital-calendar .fc .fc-day-today {
          background: #ecfdf5 !important; /* emerald-50 */
        }
        .vascuvital-calendar .fc .fc-day-today .fc-col-header-cell-cushion,
        .vascuvital-calendar .fc .fc-timegrid-col.fc-day-today .fc-timegrid-col-frame {
          background: #f0fdfa !important;
        }
        /* Bordes entre celdas del mes más definidos */
        .vascuvital-calendar .fc-daygrid-day-frame {
          border-bottom: 1px solid #cbd5e1 !important;
        }
        /* Separador de semanas más marcado */
        .vascuvital-calendar .fc .fc-daygrid-day-top {
          border-bottom: 1px dashed #cbd5e1 !important;
        }
      `}</style>

      {/* ── Modal crear cita ──────────────────────────────────────────────── */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Nueva cita</DialogTitle>
            <DialogDescription>Completa los datos para agendar la consulta.</DialogDescription>
          </DialogHeader>

          {/* Chip fecha/hora */}
          <div className="flex items-center gap-2.5 rounded-lg border border-emerald-100 bg-emerald-50/60 px-3.5 py-2.5">
            <CalendarDays className="h-4 w-4 text-emerald-600" />
            <span className="text-sm font-medium text-emerald-900">
              {form.date || "—"}{" · "}{form.time || "—"}
            </span>
          </div>

          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Fecha</Label>
                <Input
                  type="date"
                  value={form.date}
                  onChange={(e) => setForm({ ...form, date: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>Hora</Label>
                <Input
                  type="time"
                  value={form.time}
                  onChange={(e) => setForm({ ...form, time: e.target.value })}
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="flex items-center gap-1.5"><User className="h-3.5 w-3.5 text-slate-400" /> Paciente</Label>
                <button
                  type="button"
                  onClick={() => { setNewPatientForm({ waId: "", fullName: "", whatsappName: "" }); setNewPatientError(null); setNewPatientOpen(true); }}
                  className="flex items-center gap-1 text-xs font-medium text-emerald-600 hover:text-emerald-700"
                >
                  <UserPlus className="h-3.5 w-3.5" /> Nuevo paciente
                </button>
              </div>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  value={patientQuery}
                  onChange={(e) => onPatientSearch(e.target.value)}
                  onFocus={() => openPatientDropdown("create")}
                  placeholder={form.patientId ? patientQuery : "Buscar paciente por nombre o WhatsApp…"}
                  className="pl-9 pr-9"
                />
                <ChevronDown className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 pointer-events-none" />
                {patientDropdownOpen && (
                  <div className="absolute z-50 mt-1 max-h-64 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg">
                    {patientSearchLoading ? (
                      <div className="px-3 py-3 text-center text-sm text-slate-400">Buscando…</div>
                    ) : patientResults.length === 0 ? (
                      <div className="px-3 py-3 text-center text-sm text-slate-400">
                        Sin resultados.
                        <button
                          type="button"
                          onClick={() => { setNewPatientForm({ waId: "", fullName: "", whatsappName: "" }); setNewPatientError(null); setNewPatientOpen(true); setPatientDropdownOpen(false); }}
                          className="ml-1 text-emerald-600 hover:text-emerald-700 font-medium"
                        >
                          Crear nuevo
                        </button>
                      </div>
                    ) : (
                      patientResults.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => selectPatient(p)}
                          className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left text-sm hover:bg-slate-50"
                        >
                          <span className="font-medium text-slate-900">{p.fullName ?? "Sin nombre"}</span>
                          <span className="text-xs text-slate-400">{p.waId}</span>
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>
              {form.patientId && (
                <p className="text-xs text-emerald-600">✓ Paciente seleccionado</p>
              )}
            </div>

            <div className="space-y-2">
              <Label className="flex items-center gap-1.5"><Stethoscope className="h-3.5 w-3.5 text-slate-400" /> Doctor</Label>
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
              <Label className="flex items-center gap-1.5"><StickyNote className="h-3.5 w-3.5 text-slate-400" /> Notas</Label>
              <Textarea
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                placeholder="Opcional — motivo de consulta, indicaciones, etc."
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
            <Button variant="outline" onClick={() => setModalOpen(false)}>Cancelar</Button>
            <Button onClick={createAppointment} disabled={saving}>
              {saving ? "Guardando…" : "Crear cita"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Modal detalle / editar cita ──────────────────────────────────── */}
      <Dialog open={!!detailEvent} onOpenChange={(o) => { if (!o) { setDetailEvent(null); setEditMode(false); setConfirmDelete(false); } }}>
        {detailEvent && (
          <DialogContent>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                {editMode ? <><Pencil className="h-4 w-4" /> Editar cita</> : "Detalle de cita"}
              </DialogTitle>
              {editMode && <DialogDescription>Modifica los datos de la cita y guarda los cambios.</DialogDescription>}
            </DialogHeader>

            {editMode ? (
              /* ── Modo EDICIÓN ── */
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <Label>Fecha</Label>
                    <Input
                      type="date"
                      value={editForm.date}
                      onChange={(e) => setEditForm({ ...editForm, date: e.target.value })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Hora</Label>
                    <Input
                      type="time"
                      value={editForm.time}
                      onChange={(e) => setEditForm({ ...editForm, time: e.target.value })}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label className="flex items-center gap-1.5"><User className="h-3.5 w-3.5 text-slate-400" /> Paciente</Label>
                    <button
                      type="button"
                      onClick={() => { setPickerTarget("edit"); setNewPatientForm({ waId: "", fullName: "", whatsappName: "" }); setNewPatientError(null); setNewPatientOpen(true); }}
                      className="flex items-center gap-1 text-xs font-medium text-emerald-600 hover:text-emerald-700"
                    >
                      <UserPlus className="h-3.5 w-3.5" /> Nuevo paciente
                    </button>
                  </div>
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <Input
                      value={patientQuery}
                      onChange={(e) => onPatientSearch(e.target.value)}
                      onFocus={() => openPatientDropdown("edit")}
                      placeholder={editForm.patientId ? patientQuery : "Buscar paciente por nombre o WhatsApp…"}
                      className="pl-9 pr-9"
                    />
                    <ChevronDown className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 pointer-events-none" />
                    {patientDropdownOpen && pickerTarget === "edit" && (
                      <div className="absolute z-50 mt-1 max-h-64 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg">
                        {patientSearchLoading ? (
                          <div className="px-3 py-3 text-center text-sm text-slate-400">Buscando…</div>
                        ) : patientResults.length === 0 ? (
                          <div className="px-3 py-3 text-center text-sm text-slate-400">
                            Sin resultados.
                            <button
                              type="button"
                              onClick={() => { setNewPatientForm({ waId: "", fullName: "", whatsappName: "" }); setNewPatientError(null); setNewPatientOpen(true); setPatientDropdownOpen(false); }}
                              className="ml-1 text-emerald-600 hover:text-emerald-700 font-medium"
                            >
                              Crear nuevo
                            </button>
                          </div>
                        ) : (
                          patientResults.map((p) => (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => selectPatient(p)}
                              className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left text-sm hover:bg-slate-50"
                            >
                              <span className="font-medium text-slate-900">{p.fullName ?? "Sin nombre"}</span>
                              <span className="text-xs text-slate-400">{p.waId}</span>
                            </button>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                  {editForm.patientId && (
                    <p className="text-xs text-emerald-600">✓ Paciente seleccionado</p>
                  )}
                </div>

                <div className="space-y-2">
                  <Label className="flex items-center gap-1.5"><Stethoscope className="h-3.5 w-3.5 text-slate-400" /> Doctor</Label>
                  <Select value={editForm.doctorId} onChange={(e) => setEditForm({ ...editForm, doctorId: e.target.value })}>
                    <option value="">Seleccionar doctor…</option>
                    {doctors.map((d) => (
                      <option key={d.id} value={d.id}>{d.name}</option>
                    ))}
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label>Estado</Label>
                  <Select value={editForm.status} onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}>
                    <option value="CONFIRMED">Confirmada</option>
                    <option value="COMPLETED">Completada</option>
                    <option value="CANCELLED">Cancelada</option>
                    <option value="NO_SHOW">No asistió</option>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label className="flex items-center gap-1.5"><StickyNote className="h-3.5 w-3.5 text-slate-400" /> Notas</Label>
                  <Textarea
                    value={editForm.notes}
                    onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })}
                    placeholder="Opcional — motivo de consulta, indicaciones, etc."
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
            ) : (
              /* ── Modo VISTA (detalle) ── */
              <div className="space-y-4">
                {/* Paciente */}
                <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
                    <User className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Paciente</p>
                    <p className="truncate text-base font-semibold text-slate-900">{detailEvent.extendedProps.patientName}</p>
                  </div>
                </div>

                {/* Doctor + fecha/hora */}
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-slate-200 p-4">
                    <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                      <Stethoscope className="h-3.5 w-3.5" /> Doctor
                    </p>
                    <p className="mt-1.5 flex items-center gap-2 font-medium text-slate-900">
                      <span className="h-2.5 w-2.5 rounded-full ring-2 ring-slate-100" style={{ background: detailDoctorColor }} />
                      {detailEvent.extendedProps.doctorName}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 p-4">
                    <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                      <Clock className="h-3.5 w-3.5" /> Fecha y hora
                    </p>
                    <p className="mt-1.5 font-medium capitalize text-slate-900">
                      {new Date(detailEvent.start).toLocaleDateString("es-PE", { timeZone: "America/Lima", weekday: "short", day: "numeric", month: "short" })}
                    </p>
                    <p className="text-sm text-slate-500">
                      {new Date(detailEvent.start).toLocaleTimeString("es-PE", { timeZone: "America/Lima", hour: "2-digit", minute: "2-digit", hour12: false })}
                      {" – "}
                      {new Date(detailEvent.end).toLocaleTimeString("es-PE", { timeZone: "America/Lima", hour: "2-digit", minute: "2-digit", hour12: false })}
                    </p>
                  </div>
                </div>

                {/* Estado */}
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Estado</span>
                  <Badge variant={STATUS_VARIANT[detailEvent.extendedProps.status] ?? "secondary"}>
                    {STATUS_LABEL[detailEvent.extendedProps.status] ?? detailEvent.extendedProps.status}
                  </Badge>
                </div>

                {/* Notas */}
                {detailEvent.extendedProps.notes && (
                  <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3.5">
                    <p className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                      <StickyNote className="h-3.5 w-3.5" /> Notas
                    </p>
                    <p className="text-sm text-slate-700">{detailEvent.extendedProps.notes}</p>
                  </div>
                )}
              </div>
            )}

            <DialogFooter className="flex-wrap gap-2">
              {editMode ? (
                <>
                  <Button variant="outline" size="sm" onClick={closeEditMode} disabled={editSaving}>Cancelar</Button>
                  <Button size="sm" onClick={saveEdit} disabled={editSaving} className="gap-1.5">
                    <Save className="h-3.5 w-3.5" /> {editSaving ? "Guardando…" : "Guardar cambios"}
                  </Button>
                </>
              ) : (
                <>
                  <Button variant="outline" size="sm" onClick={openEditMode} className="gap-1.5">
                    <Pencil className="h-3.5 w-3.5" /> Editar
                  </Button>
                  {isMobile && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={sendReminder}
                      disabled={reminderLoading}
                      className="gap-1.5 text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50"
                    >
                      {reminderLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                      Recordatorio
                    </Button>
                  )}
                  <Button variant="outline" size="sm" onClick={() => changeStatus(detailEvent.id, "COMPLETED")} className="gap-1.5">
                    <Check className="h-3.5 w-3.5" /> Completar
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => changeStatus(detailEvent.id, "NO_SHOW")} className="gap-1.5">
                    <XCircle className="h-3.5 w-3.5" /> No asistió
                  </Button>
                  <Button variant="destructive" size="sm" onClick={() => setConfirmDelete(true)} className="gap-1.5">
                    <Trash2 className="h-3.5 w-3.5" /> Eliminar
                  </Button>
                </>
              )}
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>

      {/* ── Confirmación de eliminación ──────────────────────────────────── */}
      <Dialog open={confirmDelete} onOpenChange={(o) => !o && setConfirmDelete(false)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Trash2 className="h-4 w-4 text-red-600" /> Eliminar cita
            </DialogTitle>
            <DialogDescription>
              Esta acción no se puede deshacer. La cita se borrará definitivamente de la base de datos.
            </DialogDescription>
          </DialogHeader>

          {detailEvent && (
            <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3.5">
              <p className="text-sm text-slate-700">
                <span className="font-semibold">{detailEvent.extendedProps.patientName}</span>
                {" — "}
                {detailEvent.extendedProps.doctorName}
              </p>
              <p className="mt-1 text-sm text-slate-500">
                {new Date(detailEvent.start).toLocaleDateString("es-PE", { timeZone: "America/Lima", weekday: "short", day: "numeric", month: "short" })}
                {" · "}
                {new Date(detailEvent.start).toLocaleTimeString("es-PE", { timeZone: "America/Lima", hour: "2-digit", minute: "2-digit", hour12: false })}
              </p>
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmDelete(false)} disabled={deleting}>Cancelar</Button>
            <Button variant="destructive" onClick={deleteAppointment} disabled={deleting} className="gap-1.5">
              <Trash2 className="h-3.5 w-3.5" /> {deleting ? "Eliminando…" : "Eliminar definitivamente"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {/* ── Modal: Nuevo paciente (desde el calendario) ──────────────────── */}
      <Dialog open={newPatientOpen} onOpenChange={(o) => { if (!o) { setNewPatientOpen(false); setNewPatientError(null); } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <UserPlus className="h-4 w-4 text-emerald-600" /> Nuevo paciente
            </DialogTitle>
            <DialogDescription>
              Crea un paciente rápido. Se seleccionará automáticamente para esta cita.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-2">
              <Label>WhatsApp (número) <span className="text-destructive">*</span></Label>
              <Input
                value={newPatientForm.waId}
                onChange={(e) => setNewPatientForm({ ...newPatientForm, waId: e.target.value })}
                placeholder="Ej. 51987654321 (solo dígitos)"
                inputMode="tel"
              />
              <p className="text-xs text-slate-400">Identificador único del paciente.</p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Nombre completo</Label>
                <Input
                  value={newPatientForm.fullName}
                  onChange={(e) => setNewPatientForm({ ...newPatientForm, fullName: e.target.value })}
                  placeholder="Ej. María García"
                />
              </div>
              <div className="space-y-2">
                <Label>Nombre de WhatsApp</Label>
                <Input
                  value={newPatientForm.whatsappName}
                  onChange={(e) => setNewPatientForm({ ...newPatientForm, whatsappName: e.target.value })}
                  placeholder="Opcional"
                />
              </div>
            </div>

            {newPatientError && (
              <p className="flex items-center gap-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-destructive">
                <XCircle className="h-4 w-4 shrink-0" /> {newPatientError}
              </p>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => { setNewPatientOpen(false); setNewPatientError(null); }} disabled={newPatientSaving}>
              Cancelar
            </Button>
            <Button onClick={createNewPatient} disabled={newPatientSaving} className="gap-1.5">
              <UserPlus className="h-3.5 w-3.5" /> {newPatientSaving ? "Creando…" : "Crear y seleccionar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
