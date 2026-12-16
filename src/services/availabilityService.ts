// src/services/availabilityService.ts
// Motor de disponibilidad — lógica PURA y determinista (sin reloj real).
// Cruza DoctorSchedule + ScheduleException + Appointment(CONFIRMED) para
// calcular slots de 20 min en America/Lima. Omite horarios pasados si la
// fecha es "hoy". Calcula `next_available_dates` (próximos 3 días con cupo).
// SPEC.md §5 (GET /api/v1/availability).

import type {
  Doctor,
  DoctorSchedule,
  ScheduleException,
  Appointment,
  Prisma,
} from "@prisma/client";
import { DateTime } from "luxon";
import {
  LIMA_TZ,
  parseDateInLima,
  timeToMinutes,
  minutesToTime,
  combineDateAndTime,
  getDayOfWeek,
  dayOfWeekName,
  addDays,
  isSameDay,
} from "@/lib/timezone";

// ── Tipos de entrada (dependencias inyectables para tests deterministas) ─────

/** Horario recurrente semanal de un doctor. */
export interface ScheduleEntry {
  doctorId: string;
  dayOfWeek: number; // 0-6
  startTime: string; // "HH:mm"
  endTime: string; // "HH:mm"
  shiftLabel: "Manana" | "Tarde" | "Noche";
  slotDurationMin: number;
  isActive: boolean;
}

/** Excepción de agenda (feriado, día libre, turno especial). */
export interface ExceptionEntry {
  date: string; // "YYYY-MM-DD"
  doctorId: string | null; // null = todo el consultorio
  type: "HOLIDAY" | "DAY_OFF" | "CUSTOM_SHIFT";
  startTime: string | null; // "HH:mm" (CUSTOM_SHIFT)
  endTime: string | null; // "HH:mm" (CUSTOM_SHIFT)
  reason?: string | null;
}

/** Cita confirmada que ocupa un slot. */
export interface BookedSlot {
  doctorId: string;
  startAt: Date; // UTC (como viene de TIMESTAMPTZ)
}

/** Turno resultante con sus slots libres. */
export interface ShiftResult {
  doctor_id: string;
  doctor_name: string;
  shift_label: string; // "Mañana" | "Tarde" | "Noche"
  slots: string[]; // ["08:00", "08:20", ...]
}

/** Resultado del cálculo de disponibilidad. */
export interface AvailabilityResult {
  date: string; // "YYYY-MM-DD"
  day_of_week: string; // "Miércoles"
  status: "AVAILABLE" | "NO_ATTENTION" | "HOLIDAY" | "FULL";
  reason: string | null;
  shifts: ShiftResult[];
  next_available_dates: string[]; // ["YYYY-MM-DD", ...]
}

export type AvailabilityQueryInput = {
  schedules: ScheduleEntry[];
  exceptions: ExceptionEntry[];
  booked: BookedSlot[];
  doctors: { id: string; name: string; isActive: boolean; slotDurationMin?: number }[];
};

// ── Etiquetas de turno legibles en español ────────────────────────────────────
const SHIFT_LABEL_ES: Record<string, string> = {
  Manana: "Mañana",
  Tarde: "Tarde",
  Noche: "Noche",
};

// ── Helpers internos ───────────────────────────────────────────────────────────

/** Convierte un Date (punto absoluto UTC) a DateTime en zona America/Lima. */
function fromJsDateInLima(d: Date): DateTime {
  return DateTime.fromJSDate(d, { zone: LIMA_TZ });
}

function getOrInit<K, V>(map: Map<K, V[]>, key: K): V[] {
  let arr = map.get(key);
  if (!arr) {
    arr = [];
    map.set(key, arr);
  }
  return arr;
}

/**
 * Genera los minutos de inicio de cada slot de `slotDurationMin` dentro de
 * [startMin, endMin). El último slot cabe completo antes de endMin.
 */
function generateSlotMinutes(
  startMin: number,
  endMin: number,
  slotDurationMin: number,
): number[] {
  const slots: number[] = [];
  for (let t = startMin; t + slotDurationMin <= endMin; t += slotDurationMin) {
    slots.push(t);
  }
  return slots;
}

/** Infiere el turno (Mañana/Tarde/Noche) desde la hora de inicio "HH:mm". */
function inferShiftLabel(startTime: string): "Manana" | "Tarde" | "Noche" {
  const m = timeToMinutes(startTime);
  if (m < 12 * 60) return "Manana"; // < 12:00
  if (m < 18 * 60) return "Tarde"; // 12:00-17:59
  return "Noche"; // >= 18:00
}

// ── Núcleo: cálculo de slots para una fecha ───────────────────────────────────

interface ComputeInput {
  dateStr: string; // "YYYY-MM-DD"
  schedules: ScheduleEntry[];
  exceptions: ExceptionEntry[];
  booked: BookedSlot[];
  doctors: { id: string; name: string; isActive: boolean; slotDurationMin?: number }[];
  now: Date; // inyectable para tests deterministas
}

interface ComputeResult {
  shifts: ShiftResult[];
  status: AvailabilityResult["status"];
  reason: string | null;
}

function computeShiftsForDate(input: ComputeInput): ComputeResult {
  const { dateStr, schedules, exceptions, booked, doctors, now } = input;
  const date = parseDateInLima(dateStr);
  const dow = getDayOfWeek(date); // 0-6
  const nowDt = fromJsDateInLima(now);
  const isToday = isSameDay(date, nowDt);

  // 1) Excepciones para esta fecha.
  const dayExceptions = exceptions.filter((e) => e.date === dateStr);

  // ¿Feriado global (doctorId null, HOLIDAY)? → sin atención para nadie.
  const globalHoliday = dayExceptions.find(
    (e) => e.doctorId === null && e.type === "HOLIDAY",
  );
  if (globalHoliday) {
    return {
      shifts: [],
      status: "HOLIDAY",
      reason: globalHoliday.reason ?? "Feriado",
    };
  }

  // Mapea doctorId -> excepciones que lo afectan (globales + propias).
  const exceptionsByDoctor = new Map<string, ExceptionEntry[]>();
  for (const e of dayExceptions) {
    if (e.doctorId === null) {
      for (const d of doctors) {
        if (d.isActive) getOrInit(exceptionsByDoctor, d.id).push(e);
      }
    } else {
      getOrInit(exceptionsByDoctor, e.doctorId).push(e);
    }
  }

  // 2) Excepciones CUSTOM_SHIFT para esta fecha (turnos especiales puntuales
  //    que reemplazan el horario recurrente de un doctor ese día). Se evalúan
  //    ANTES del corte de "no hay horario recurrente" porque un doctor puede
  //    tener un turno especial un día que normalmente no atiende.
  const customShiftsForDay = dayExceptions.filter(
    (e) => e.type === "CUSTOM_SHIFT" && e.startTime && e.endTime,
  );

  // 3) Horarios recurrentes activos para el día de la semana.
  const daySchedules = schedules.filter((s) => s.dayOfWeek === dow && s.isActive);

  // Si no hay horario recurrente Y no hay CUSTOM_SHIFT para ningún doctor ese
  // día, entonces efectivamente no hay atención.
  if (daySchedules.length === 0 && customShiftsForDay.length === 0) {
    return {
      shifts: [],
      status: "NO_ATTENTION",
      reason: "No hay atención programada para este día",
    };
  }

  // 3) Por cada doctor, construir bloques efectivos + slots libres.
  //    Agrupamos horarios recurrentes por doctor para aplicar excepciones
  //    (DAY_OFF / CUSTOM_SHIFT) a nivel de doctor, no por turno individual.
  const shiftResults: ShiftResult[] = [];

  // doctorId -> horarios recurrentes de ese día
  const schedulesByDoctor = new Map<string, ScheduleEntry[]>();
  for (const sched of daySchedules) {
    getOrInit(schedulesByDoctor, sched.doctorId).push(sched);
  }

  // Asegurar que los doctores con CUSTOM_SHIFT ese día también entren al loop
  // aunque no tengan horario recurrente (p. ej. un turno especial un jueves
  // cuando el doctor normalmente no atiende los jueves).
  for (const e of customShiftsForDay) {
    if (e.doctorId && !schedulesByDoctor.has(e.doctorId)) {
      schedulesByDoctor.set(e.doctorId, []);
    }
  }

  for (const [doctorId, docSchedules] of schedulesByDoctor) {
    const doctor = doctors.find((d) => d.id === doctorId);
    if (!doctor || !doctor.isActive) continue;

    const docExcs = exceptionsByDoctor.get(doctorId) ?? [];

    // DAY_OFF u HOLIDAY a nivel de doctor → sin slots ese día.
    // (Los feriados globales ya se resolvieron antes; aquí cubrimos el caso de
    // un feriado o día libre aplicado a un doctor concreto desde el panel.)
    if (docExcs.some((e) => e.type === "DAY_OFF" || e.type === "HOLIDAY")) continue;

    // Bloques efectivos:
    //  - Si hay CUSTOM_SHIFT(s) para el doctor ese día, REEMPLAZAN todos los
    //    turnos recurrentes (el turno especial define la atención del día).
    //  - Si no, se usan los turnos recurrentes tal cual.
    type Block = { startMin: number; endMin: number; label: string };
    const blocks: Block[] = [];
    const customShifts = docExcs.filter((e) => e.type === "CUSTOM_SHIFT");

    if (customShifts.length > 0) {
      for (const cs of customShifts) {
        if (cs.startTime && cs.endTime) {
          blocks.push({
            startMin: timeToMinutes(cs.startTime),
            endMin: timeToMinutes(cs.endTime),
            label: SHIFT_LABEL_ES[inferShiftLabel(cs.startTime)] ?? "Turno",
          });
        }
      }
    } else {
      for (const sched of docSchedules) {
        blocks.push({
          startMin: timeToMinutes(sched.startTime),
          endMin: timeToMinutes(sched.endTime),
          label: SHIFT_LABEL_ES[sched.shiftLabel] ?? sched.shiftLabel,
        });
      }
    }

    // Slots confirmados de este doctor para este día → minutos desde medianoche (Lima).
    const bookedMinutesForDoctor = new Set<number>();
    for (const b of booked) {
      if (b.doctorId !== doctorId) continue;
      const bStart = fromJsDateInLima(b.startAt);
      if (!isSameDay(bStart, date)) continue;
      bookedMinutesForDoctor.add(bStart.hour * 60 + bStart.minute);
    }

    const slotDuration =
      docSchedules[0]?.slotDurationMin ?? doctor.slotDurationMin ?? 20;

    for (const block of blocks) {
      const slotMinutes = generateSlotMinutes(
        block.startMin,
        block.endMin,
        slotDuration,
      );

      const freeSlots: string[] = [];
      for (const sm of slotMinutes) {
        if (bookedMinutesForDoctor.has(sm)) continue; // ocupado

        // Omite horarios pasados si la fecha es hoy.
        if (isToday) {
          const slotDt = combineDateAndTime(date, minutesToTime(sm));
          if (slotDt <= nowDt) continue;
        }
        freeSlots.push(minutesToTime(sm));
      }

      if (freeSlots.length > 0) {
        shiftResults.push({
          doctor_id: doctorId,
          doctor_name: doctor.name,
          shift_label: block.label,
          slots: freeSlots,
        });
      }
    }
  }

  if (shiftResults.length === 0) {
    return {
      shifts: [],
      status: "FULL",
      reason: "No hay cupos disponibles para este día",
    };
  }

  // Ordenar turnos por hora de inicio del primer slot.
  shiftResults.sort((a, b) => (a.slots[0] ?? "").localeCompare(b.slots[0] ?? ""));

  return { shifts: shiftResults, status: "AVAILABLE", reason: null };
}

// ── Cálculo de next_available_dates (próximos 3 días con cupo) ────────────────

/**
 * Busca los próximos `count` días (desde `startFrom` en Lima) con al menos un
 * slot libre. Tope de seguridad: 60 días.
 */
function computeNextAvailableDates(
  startFrom: string, // "YYYY-MM-DD"
  count: number,
  data: AvailabilityQueryInput,
  now: Date,
): string[] {
  const result: string[] = [];
  let cursor = parseDateInLima(startFrom);

  for (let i = 0; i < 60 && result.length < count; i++) {
    const dateStr = cursor.toFormat("yyyy-MM-dd");
    const r = computeShiftsForDate({
      dateStr,
      schedules: data.schedules,
      exceptions: data.exceptions,
      booked: data.booked,
      doctors: data.doctors,
      now,
    });
    if (r.status === "AVAILABLE") {
      result.push(dateStr);
    }
    cursor = addDays(cursor, 1);
  }
  return result;
}

// ── API pública del servicio ──────────────────────────────────────────────────

export interface GetAvailabilityInput extends AvailabilityQueryInput {
  date: string; // "YYYY-MM-DD"
  now?: Date; // inyectable para tests (default = ahora real)
}

export function getAvailability(input: GetAvailabilityInput): AvailabilityResult {
  const { date, schedules, exceptions, booked, doctors } = input;
  const now = input.now ?? new Date();

  const dateDt = parseDateInLima(date);
  const dowName = dayOfWeekName(dateDt);

  const computed = computeShiftsForDate({
    dateStr: date,
    schedules,
    exceptions,
    booked,
    doctors,
    now,
  });

  let nextAvailableDates: string[] = [];
  if (computed.status !== "AVAILABLE") {
    const tomorrow = addDays(dateDt, 1).toFormat("yyyy-MM-dd");
    nextAvailableDates = computeNextAvailableDates(
      tomorrow,
      3,
      { schedules, exceptions, booked, doctors },
      now,
    );
  }

  return {
    date,
    day_of_week: dowName,
    status: computed.status,
    reason: computed.reason,
    shifts: computed.shifts,
    next_available_dates: nextAvailableDates,
  };
}

// ── Mappers desde tipos Prisma (para el futuro endpoint HTTP) ─────────────────

export function mapScheduleEntry(s: DoctorSchedule & { doctor: Doctor }): ScheduleEntry {
  return {
    doctorId: s.doctorId,
    dayOfWeek: s.dayOfWeek,
    startTime: s.startTime,
    endTime: s.endTime,
    shiftLabel: s.shiftLabel,
    slotDurationMin: s.doctor.slotDurationMin,
    isActive: s.isActive && s.doctor.isActive,
  };
}

export function mapExceptionEntry(e: ScheduleException): ExceptionEntry {
  // `date` es @db.Date (sin zona horaria). Prisma lo devuelve como JS Date a
  // medianoche UTC. NO se le debe aplicar zona Lima (UTC-5) porque desplazaría
  // la fecha un día hacia atrás. Se extrae el YYYY-MM-DD directamente del
  // Date UTC para preservar la fecha exacta que se guardó.
  return {
    date: extractDateString(e.date),
    doctorId: e.doctorId,
    type: e.type,
    startTime: e.startTime,
    endTime: e.endTime,
    reason: e.reason,
  };
}

/** Extrae "YYYY-MM-DD" de un Date (interpretado como fecha UTC pura, sin zona). */
function extractDateString(d: Date): string {
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(d.getUTCDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

export function mapBookedSlot(a: Appointment): BookedSlot {
  return { doctorId: a.doctorId, startAt: a.startAt };
}

export type { Prisma };
