// src/lib/reminderTemplate.ts
// Plantillas de recordatorio con variables. SPEC: el panel genera el
// mensaje formateado y lo envía a WhatsApp (api.whatsapp.com/send en móvil,
// inyección en WhatsApp Web en PC). Las plantillas son configurables en
// /settings y soportan múltiples variantes.

import type { Doctor, Patient, Appointment } from "@prisma/client";

/**
 * Plantilla por defecto. Persistida en AppSetting (key = REMINDER_TEMPLATES).
 * Variables soportadas (reemplazo insensible a mayúsculas):
 *   {{patient_name}}        → nombre del paciente (o waId si no tiene)
 *   {{doctor_name}}         → nombre del doctor
 *   {{doctor_specialty}}    → especialidad del doctor
 *   {{doctor_cmp}}           → CMP del doctor (ej. "40023")
 *   {{doctor_rne}}           → RNE del doctor (ej. "23606")
 *   {{appointment_date}}     → fecha larga en Lima (ej. "lun 14 dic 2026")
 *   {{appointment_time}}     → hora en Lima (ej. "09:00")
 *   {{appointment_datetime}} → fecha + hora combinadas
 */
export const DEFAULT_REMINDER_TEMPLATE = `[{{patient_name}}], tienes reservada una cita médica con el {{doctor_name}}, médico cirujano especialista {{doctor_specialty}}, con CMP {{doctor_cmp}} – RNE {{doctor_rne}}, para el día {{appointment_datetime}}, en:

🏥 Lugar de atención:
🛑 Pueblo Libre – Lima
↪️ Av. Brasil N.º 2730, Edificio Qualis, Consultorio 502.

📍Referencia:
https://maps.app.goo.gl/vVqPq99NSLFSAqcM9

¿Nos podría confirmar su asistencia?`;

// Plantilla para Dra. Cindy (especialidad distinta según el ejemplo del usuario)
export const DEFAULT_TEMPLATE_CINDY = `[{{patient_name}}], tienes reservada una cita médica con la {{doctor_name}}, médico cirujano especialista en {{doctor_specialty}}, con CMP {{doctor_cmp}} – RNE {{doctor_rne}}, para el día de mañana {{appointment_date}} a las {{appointment_time}} horas en:

🏥 Lugar de atención:
🛑 Pueblo Libre – Lima
↪️ Av. Brasil N.º 2730, Edificio Qualis, Consultorio 502.

📍Referencia:
https://maps.app.goo.gl/vVqPq99NSLFSAqcM9`;

// Clave de AppSetting para la plantilla (compatibilidad hacia atrás: una sola plantilla).
export const REMINDER_TEMPLATE_KEY = "REMINDER_TEMPLATE";

// Clave de AppSetting para múltiples plantillas (JSON array de {name, template}).
export const REMINDER_TEMPLATES_KEY = "REMINDER_TEMPLATES";

/** Lista de variables disponibles para mostrarlas en el editor. */
export const TEMPLATE_VARIABLES = [
  { token: "{{patient_name}}", label: "Nombre del paciente" },
  { token: "{{doctor_name}}", label: "Nombre del doctor" },
  { token: "{{doctor_specialty}}", label: "Especialidad del doctor" },
  { token: "{{doctor_cmp}}", label: "CMP del doctor" },
  { token: "{{doctor_rne}}", label: "RNE del doctor" },
  { token: "{{appointment_date}}", label: "Fecha de la cita" },
  { token: "{{appointment_time}}", label: "Hora de la cita" },
  { token: "{{appointment_datetime}}", label: "Fecha y hora combinadas" },
];

/** Estructura de una plantilla guardada. */
export interface ReminderTemplate {
  id: string; // identificador único (ej. "default", "cindy")
  name: string; // nombre para mostrar (ej. "Plantilla general", "Dra. Cindy")
  template: string; // texto con variables {{...}}
}

/** Plantillas por defecto que se cargan si no hay ninguna configurada. */
export const DEFAULT_TEMPLATES: ReminderTemplate[] = [
  {
    id: "default",
    name: "Plantilla general",
    template: DEFAULT_REMINDER_TEMPLATE,
  },
  {
    id: "cindy",
    name: "Dra. Cindy Vásquez",
    template: DEFAULT_TEMPLATE_CINDY,
  },
];

interface ReminderContext {
  patient: Pick<Patient, "fullName" | "waId">;
  doctor: Pick<Doctor, "name" | "specialty" | "cmp" | "rne">;
  appointment: Pick<Appointment, "startAt">;
}

/** Fecha larga en Lima (ej. "lun 14 dic 2026"). */
function formatDateLima(date: Date): string {
  return new Date(date).toLocaleDateString("es-PE", {
    timeZone: "America/Lima",
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/** Fecha corta en Lima (ej. "11/12/2026"). */
function formatDateShortLima(date: Date): string {
  return new Date(date).toLocaleDateString("es-PE", {
    timeZone: "America/Lima",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

/** Hora HH:mm en Lima. */
function formatTimeLima(date: Date): string {
  return new Date(date).toLocaleTimeString("es-PE", {
    timeZone: "America/Lima",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

/**
 * Rellena la plantilla con los datos de la cita.
 * Los valores faltantes (ej. CMP/RNE vacíos) se reemplazan por "".
 */
export function renderReminderTemplate(template: string, ctx: ReminderContext): string {
  const patientName = ctx.patient.fullName?.trim() || ctx.patient.waId;
  const doctorName = ctx.doctor.name;
  const specialty = ctx.doctor.specialty ?? "Cirugía Cardiovascular";
  const cmp = ctx.doctor.cmp ?? "";
  const rne = ctx.doctor.rne ?? "";
  const date = formatDateLima(ctx.appointment.startAt);
  const dateShort = formatDateShortLima(ctx.appointment.startAt);
  const time = formatTimeLima(ctx.appointment.startAt);
  const datetime = `${date} a las ${time}`;

  const replacements: Record<string, string> = {
    "{{patient_name}}": patientName,
    "{{doctor_name}}": doctorName,
    "{{doctor_specialty}}": specialty,
    "{{doctor_cmp}}": cmp,
    "{{doctor_rne}}": rne,
    "{{appointment_date}}": dateShort,
    "{{appointment_time}}": time,
    "{{appointment_datetime}}": datetime,
  };

  let result = template;
  for (const [token, value] of Object.entries(replacements)) {
    // Reemplazo insensible a mayúsculas/minúsculas del token.
    // Se usa un replacer en función para que `$` en el valor no se interprete
    // como patrón especial de String.replace ($&, $1, etc.).
    const re = new RegExp(token.replace(/[{}]/g, "\\$&"), "gi");
    result = result.replace(re, () => value);
  }
  return result;
}

/**
 * Construye la URL de WhatsApp (api.whatsapp.com/send) con el mensaje
 * pre-cargado. `phone` debe ser el waId del paciente en formato E.164
 * (solo dígitos, sin "+").
 */
export function buildWhatsAppUrl(phone: string, message: string): string {
  const params = new URLSearchParams({
    phone,
    text: message,
  });
  return `https://api.whatsapp.com/send?${params.toString()}`;
}

/** Valida la forma mínima de una plantilla almacenada. */
function isReminderTemplate(value: unknown): value is ReminderTemplate {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.id === "string" &&
    v.id.length > 0 &&
    typeof v.name === "string" &&
    typeof v.template === "string" &&
    v.template.length > 0
  );
}

/**
 * Parsea las plantillas guardadas en AppSetting (JSON string).
 * Si no hay, o el contenido es inválido, devuelve las plantillas por defecto.
 */
export function parseTemplates(json: string | null | undefined): ReminderTemplate[] {
  if (!json) return DEFAULT_TEMPLATES;
  try {
    const parsed = JSON.parse(json);
    if (Array.isArray(parsed) && parsed.length > 0 && parsed.every(isReminderTemplate)) {
      return parsed;
    }
  } catch {
    // Si el JSON es inválido, devolver los defaults.
  }
  return DEFAULT_TEMPLATES;
}

/**
 * Serializa las plantillas a JSON string para guardar en AppSetting.
 */
export function serializeTemplates(templates: ReminderTemplate[]): string {
  return JSON.stringify(templates);
}
