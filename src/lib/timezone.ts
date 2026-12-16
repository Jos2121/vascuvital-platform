// Helpers de zona horaria con Luxon.
// El consultorio opera en `America/Lima` (UTC-5). Está PROHIBIDO interpretar
// fechas "YYYY-MM-DD" como UTC: siempre se construyen dentro de Lima.
// Ver SPEC.md §2 ("Prohibido usar new Date('YYYY-MM-DD') sin zona horaria explícita").

import { DateTime } from "luxon";

/** Zona horaria fija del consultorio. */
export const LIMA_TZ = "America/Lima";

const WEEKDAY_ES: readonly string[] = [
  "Domingo",
  "Lunes",
  "Martes",
  "Miércoles",
  "Jueves",
  "Viernes",
  "Sábado",
] as const;

/** Fecha y hora actuales en America/Lima. */
export function nowInLima(): DateTime {
  return DateTime.now().setZone(LIMA_TZ);
}

/**
 * Interpreta una cadena "YYYY-MM-DD" como una fecha (a medianoche) en
 * America/Lima. NUNCA como UTC. Evita el bug clásico de `new Date("YYYY-MM-DD")`.
 */
export function parseDateInLima(dateStr: string): DateTime {
  const dt = DateTime.fromISO(dateStr, { zone: LIMA_TZ });
  if (!dt.isValid) {
    throw new Error(`Fecha inválida: "${dateStr}"`);
  }
  return dt.startOf("day");
}

/** ¿Es una fecha real en formato "YYYY-MM-DD" (rechaza 2026-02-31, 2026-13-01, etc.)? */
export function isValidDateString(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const dt = DateTime.fromISO(dateStr, { zone: LIMA_TZ });
  return dt.isValid && dt.toFormat("yyyy-MM-dd") === dateStr;
}

/** ¿Es una hora real en formato "HH:mm" (00:00–23:59)? */
export function isValidTimeString(time: string): boolean {
  const match = /^(\d{2}):(\d{2})$/.exec(time);
  if (!match) return false;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  return hours >= 0 && hours <= 23 && minutes >= 0 && minutes <= 59;
}

/** Convierte "HH:mm" a minutos desde medianoche (0-1439). */
export function timeToMinutes(time: string): number {
  const match = /^(\d{2}):(\d{2})$/.exec(time);
  if (!match) {
    throw new Error(`Hora inválida: "${time}" (esperado HH:mm)`);
  }
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) {
    throw new Error(`Hora inválida: "${time}" (fuera de rango)`);
  }
  return hours * 60 + minutes;
}

/** Convierte minutos desde medianoche a "HH:mm". */
export function minutesToTime(minutes: number): string {
  const m = ((minutes % 1440) + 1440) % 1440;
  const h = Math.floor(m / 60);
  const min = m % 60;
  return `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
}

/** Combina una fecha (DateTime en Lima) con "HH:mm" → DateTime en Lima. */
export function combineDateAndTime(date: DateTime, time: string): DateTime {
  const dt = date.set({
    hour: Math.floor(timeToMinutes(time) / 60),
    minute: timeToMinutes(time) % 60,
    second: 0,
    millisecond: 0,
  });
  if (!dt.isValid) {
    throw new Error(`Combinación fecha/hora inválida: ${time}`);
  }
  return dt;
}

/** ISO 8601 en UTC para persistir en TIMESTAMPTZ. */
export function toUtcIso(dt: DateTime): string {
  return dt.toUTC().toISO()!;
}

/** ISO 8601 en America/Lima (para respuestas API legibles). */
export function toLimaIso(dt: DateTime): string {
  return dt.setZone(LIMA_TZ).toISO()!;
}

/** Día de la semana 0 (Domingo) - 6 (Sábado). */
export function getDayOfWeek(date: DateTime): number {
  return date.weekday % 7; // Luxon: 1=Lunes..7=Domingo → convertir a 0-6
}

/** Nombre en español del día de la semana. */
export function dayOfWeekName(date: DateTime): string {
  return WEEKDAY_ES[getDayOfWeek(date)];
}

/** Nombre en español dado un entero 0-6. */
export function dayOfWeekNameByIndex(index: number): string {
  return WEEKDAY_ES[((index % 7) + 7) % 7];
}

/** ¿La fecha (en Lima) es el mismo día calendario que hoy en Lima? */
export function isTodayInLima(date: DateTime): boolean {
  const now = nowInLima();
  return date.hasSame(now, "day") && date.hasSame(now, "month") && date.hasSame(now, "year");
}

/** Suma `n` días a una fecha manteniendo la zona horaria de Lima. */
export function addDays(date: DateTime, n: number): DateTime {
  return date.plus({ days: n });
}

/** ¿Dos fechas son el mismo día calendario? */
export function isSameDay(a: DateTime, b: DateTime): boolean {
  return a.hasSame(b, "day") && a.hasSame(b, "month") && a.hasSame(b, "year");
}

/** Formatea un DateTime en Lima como "HH:mm". */
export function formatTime(dt: DateTime): string {
  return dt.setZone(LIMA_TZ).toFormat("HH:mm");
}

/** Formatea un DateTime en Lima como "YYYY-MM-DD". */
export function formatDate(dt: DateTime): string {
  return dt.setZone(LIMA_TZ).toFormat("yyyy-MM-dd");
}

/** ¿La hora (DateTime en Lima) ya pasó respecto al ahora en Lima? (mismo día) */
export function isPastInLima(dt: DateTime): boolean {
  return dt <= nowInLima();
}
