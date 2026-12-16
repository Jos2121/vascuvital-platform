// src/services/doctorScheduleService.ts
// Lógica PURA para consultar los turnos semanales de los doctores (SPEC.md §3/§5).
// Se usa desde GET /api/v1/doctors para responder "¿qué días atiende el Dr. X?".
// No accede a la base de datos: recibe los turnos ya cargados.

import { timeToMinutes, dayOfWeekNameByIndex } from "@/lib/timezone";
import { stripDiacritics } from "@/lib/textNormalize";

/** Turno semanal tal como viene de `DoctorSchedule`. */
export interface WeeklyShiftRow {
  doctorId: string;
  dayOfWeek: number; // 0 (Domingo) - 6 (Sábado)
  startTime: string; // "HH:mm"
  endTime: string; // "HH:mm"
  shiftLabel: string; // Manana | Tarde | Noche
  isActive: boolean;
}

/** Doctor con sus turnos (incluye inactivos para poder filtrarlos aquí). */
export interface DoctorWithShifts {
  id: string;
  name: string;
  slug: string;
  specialty: string | null;
  cmp: string | null;
  rne: string | null;
  slotDurationMin: number;
  isActive: boolean;
  schedules: WeeklyShiftRow[];
}

/** Un turno en la respuesta pública (día con nombre + horas). */
export interface PublicShift {
  day_of_week: number; // 0-6 (lunes=1 ... domingo=0)
  day_name: string; // "Lunes" ... "Domingo"
  start_time: string; // "HH:mm"
  end_time: string; // "HH:mm"
  shift_label: string; // "Mañana" | "Tarde" | "Noche"
}

/** Doctor en la respuesta pública. */
export interface PublicDoctor {
  doctor_id: string;
  doctor_name: string;
  slug: string;
  specialty: string | null;
  cmp: string | null;
  rne: string | null;
  slot_duration_min: number;
  working_days: string[]; // ["Viernes", ...] (sin repetir)
  shifts: PublicShift[]; // ordenados por día y hora de inicio
}

export interface DoctorRef {
  doctor_id: string;
  doctor_name: string;
  slug: string;
}

export interface DoctorScheduleResponse {
  found: boolean;
  message?: string;
  doctors: PublicDoctor[];
  /** Resumen textual listo para que el agente lo copie (1 línea por doctor). */
  summary: string[];
  available_doctors: DoctorRef[];
}

const SHIFT_LABEL_ES: Record<string, string> = {
  Manana: "Mañana",
  Tarde: "Tarde",
  Noche: "Noche",
};

/** Orden semanal: Lunes primero (1..6) y Domingo al final (0). */
function weekdaySortIndex(dayOfWeek: number): number {
  return dayOfWeek === 0 ? 7 : dayOfWeek;
}

/** Minúsculas, sin tildes, sin palabras de relleno (dr, dra, doctor...). */
function nameTokens(s: string): string[] {
  return stripDiacritics(s)
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .filter((t) => !["dr", "dra", "doctor", "doctora"].includes(t));
}

/** Mapea un doctor + sus turnos activos a la forma pública (turnos ordenados). */
export function toPublicDoctor(doctor: DoctorWithShifts): PublicDoctor {
  const shifts = doctor.schedules
    .filter((s) => s.isActive)
    .map<PublicShift>((s) => ({
      day_of_week: s.dayOfWeek,
      day_name: dayOfWeekNameByIndex(s.dayOfWeek),
      start_time: s.startTime,
      end_time: s.endTime,
      shift_label: SHIFT_LABEL_ES[s.shiftLabel] ?? s.shiftLabel,
    }))
    .sort((a, b) => {
      const dayDiff = weekdaySortIndex(a.day_of_week) - weekdaySortIndex(b.day_of_week);
      if (dayDiff !== 0) return dayDiff;
      return timeToMinutes(a.start_time) - timeToMinutes(b.start_time);
    });

  const workingDays: string[] = [];
  for (const s of shifts) {
    if (!workingDays.includes(s.day_name)) workingDays.push(s.day_name);
  }

  return {
    doctor_id: doctor.id,
    doctor_name: doctor.name,
    slug: doctor.slug,
    specialty: doctor.specialty,
    cmp: doctor.cmp,
    rne: doctor.rne,
    slot_duration_min: doctor.slotDurationMin,
    working_days: workingDays,
    shifts,
  };
}

/**
 * Filtra doctores por nombre parcial (tolerante a tildes y variantes
 * vasquez/vazquez). Devuelve los doctores brutos que coinciden.
 */
export function matchDoctorsByName(
  doctors: DoctorWithShifts[],
  nameQuery: string,
): DoctorWithShifts[] {
  const queryTokens = nameTokens(nameQuery);
  if (queryTokens.length === 0) return doctors;

  return doctors.filter((d) => {
    const tokens = nameTokens(d.name);
    return queryTokens.every((qt) => {
      const qtLoose = qt.replace(/z/g, "s");
      return tokens.some((t) => {
        const tLoose = t.replace(/z/g, "s");
        return tLoose.includes(qtLoose);
      });
    });
  });
}

/** Resumen legible de un doctor, p.ej. "Dr. X: Lunes 18:00-20:00 (Noche); ...". */
function summarizeDoctor(d: PublicDoctor): string {
  if (d.shifts.length === 0) {
    return `${d.doctor_name}: sin turnos registrados.`;
  }
  const parts = d.shifts.map(
    (s) => `${s.day_name} ${s.start_time}-${s.end_time} (${s.shift_label})`,
  );
  return `${d.doctor_name}: ${parts.join("; ")}.`;
}

/**
 * Construye la respuesta de consulta de horarios semanales.
 * - `doctor` (opcional): nombre o parte del nombre a buscar.
 */
export function buildDoctorScheduleResponse(
  doctors: DoctorWithShifts[],
  options: { doctor?: string } = {},
): DoctorScheduleResponse {
  const allActive = doctors.filter((d) => d.isActive);
  const availableDoctors: DoctorRef[] = allActive.map((d) => ({
    doctor_id: d.id,
    doctor_name: d.name,
    slug: d.slug,
  }));

  const query = options.doctor?.trim();
  const selected = query ? matchDoctorsByName(allActive, query) : allActive;

  if (query && selected.length === 0) {
    return {
      found: false,
      message: `No se encontró ningún doctor que coincida con "${query}".`,
      doctors: [],
      summary: [],
      available_doctors: availableDoctors,
    };
  }

  if (selected.length === 0) {
    return {
      found: false,
      message: "No hay doctores activos registrados.",
      doctors: [],
      summary: [],
      available_doctors: availableDoctors,
    };
  }

  const publicDoctors = selected
    .map(toPublicDoctor)
    .sort((a, b) => a.doctor_name.localeCompare(b.doctor_name, "es"));

  return {
    found: true,
    doctors: publicDoctors,
    summary: publicDoctors.map(summarizeDoctor),
    available_doctors: availableDoctors,
  };
}
