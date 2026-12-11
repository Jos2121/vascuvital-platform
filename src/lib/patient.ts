// src/lib/patient.ts
// Helpers compartidos para pacientes.

/**
 * Limpia un wa_id: string numérico sin `+` (SPEC.md §4 Patient.waId).
 * Conserva únicamente dígitos.
 */
export function cleanWaId(raw: string): string {
  return (raw ?? "").replace(/\D/g, "");
}

/** ¿El wa_id limpio es válido (suficientes dígitos)? */
export function isValidWaId(raw: string): boolean {
  const cleaned = cleanWaId(raw);
  return cleaned.length >= 6;
}
