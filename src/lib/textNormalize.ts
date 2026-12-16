// src/lib/textNormalize.ts
// Helpers de normalización de texto compartidos (búsqueda tolerante a tildes,
// mayúsculas y variantes comunes como vasquez/vazquez). Lógica PURA.

/** Quita tildes/diacríticos (NFD + elimina combining marks). */
export function stripDiacritics(s: string): string {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

/** Normaliza: sin tildes, minúsculas, espacios colapsados. */
export function normalizeText(s: string): string {
  return stripDiacritics(s).toLowerCase().replace(/\s+/g, " ").trim();
}

/** Forma "loose": normaliza + tolerancia s/z (z → s). */
export function looseText(s: string): string {
  return normalizeText(s).replace(/z/g, "s");
}

/** Forma "compact": normaliza + sin espacios (ecodoppler == eco doppler). */
export function compactText(s: string): string {
  return normalizeText(s).replace(/\s+/g, "");
}

/** Palabras significativas (longitud >= 3) de la consulta. */
export function significantWords(s: string): string[] {
  return normalizeText(s)
    .split(" ")
    .filter((w) => w.length >= 3);
}
