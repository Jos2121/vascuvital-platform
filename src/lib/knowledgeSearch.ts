// src/lib/knowledgeSearch.ts
// Búsqueda normalizada en la Knowledge Base. SPEC.md §3:
//  - Quitar tildes, pasar a minúsculas.
//  - Tolerar variantes comunes (vasquez/vazquez → s/z; ecodoppler/eco doppler).
//  - Buscar por `key` y `aliases`, con scoring por clave exacta, alias exacto
//    y coincidencia por palabras.
//
// Lógica PURA y determinista (sin DB) para facilitar tests unitarios.

import {
  compactText,
  looseText,
  normalizeText,
  significantWords,
} from "@/lib/textNormalize";

export interface KnowledgeSearchItem {
  key: string;
  aliases: string[];
  title: string;
  description: string;
  mediaType: "image" | "video" | "audio" | null;
  mediaUrl: string | null;
}

export interface KnowledgeFound {
  found: true;
  key: string;
  title: string;
  description: string;
  media_type: "image" | "video" | "audio" | null;
  media_url: string | null;
  score: number;
}

export interface KnowledgeNotFound {
  found: false;
  message: string;
}

export type KnowledgeSearchResult = KnowledgeFound | KnowledgeNotFound;

/** Umbral mínimo de score para considerar que hubo coincidencia. */
const FOUND_THRESHOLD = 25;

// El falso positivo típico (p. ej. "que días atiende la Dra. Cindy" devolviendo
// la plantilla de indicaciones solo porque el título contiene su nombre) exige
// que la coincidencia por palabras cante al menos 2 palabras significativas.
const MIN_WORDS_FOR_WORD_MATCH = 2;

/** Palabras de relleno que no aportan a la búsqueda de conocimiento. */
const STOPWORDS = new Set<string>([
  "que", "cual", "cuales", "cuando", "donde", "como", "para", "por", "con",
  "los", "las", "una", "uno", "del", "sus", "son", "esta", "este", "esto",
  "hay", "tengo", "tiene", "quisiera", "quiero", "necesito", "puede", "podria",
  "favor", "gracias", "hola", "buenas", "buenos", "usted", "hace",
]);

/**
 * Señales de que la consulta pide HORARIOS/DÍAS DE ATENCIÓN (no una plantilla
 * ni un precio). Si se detectan y el resto de la consulta solo nombra a un
 * doctor, la Knowledge Base no tiene la respuesta (los horarios viven en
 * /api/v1/doctors), así que devolver `found: false` en lugar de una plantilla.
 */
const SCHEDULE_INTENT_WORDS = new Set<string>([
  "dias", "dia", "horario", "horarios", "atiende", "atienden", "atencion",
  "trabaja", "trabajan", "turno", "turnos", "agenda", "agendar",
]);

/**
 * Conectores/determinantes que nunca son "concepto". Se aplican además de
 * STOPWORDS al decidir si el resto de la consulta es solo un nombre.
 */
const CONNECTOR_WORDS = new Set<string>([
  "de", "el", "la", "las", "los", "un", "una", "y", "o", "a", "en", "al", "su",
  "sus", "mi", "me", "te", "se", "lo",
]);

/**
 * Términos que SÍ son contenido real de la Knowledge Base. Si aparecen en la
 * consulta, nunca se descarta como "solo un nombre" (p. ej. "costo cirugía con
 * láser" debe seguir resolviendo el precio del procedimiento). No incluye
 * "horario(s)"/"consultorio": "¿qué día atiende el consultorio?" es una
 * consulta de horario, no de la plantilla general "info".
 */
const KNOWN_CONCEPT_WORDS = new Set<string>([
  "costo", "costos", "precio", "precios", "valor", "cuanto", "pago", "pagar",
  "escleroterapia", "laser", "cirugia", "varices", "extremidad", "extremidades",
  "doppler", "eco", "ecografia", "carotidea", "fistula", "arterio", "venosa",
  "informe", "medico", "cardiovascular", "curacion", "heridas", "stripping",
  "reticulares", "info", "sede", "ubicacion", "direccion",
]);

/**
 * ¿La palabra parece un nombre propio (título, nombre o apellido)? Se usa para
 * distinguir "¿qué días atiende la Dra. Cindy?" (sin respuesta en la KB) de
 * consultas con contenido real ("costo cirugía con láser").
 */
function isProperNameWord(w: string): boolean {
  return (
    ["dr", "dra", "doctor", "doctora"].includes(w) ||
    /^[a-z]$/.test(w) || // iniciales: "c", "j"
    /(cio|cia|do|da|ez|quez|rez|les|nes|ana|ina|ito|ita|ardo|erta|ino|cindy|marzano|vasquez)$/.test(w)
  );
}

/**
 * ¿La consulta pide horarios/días de atención? Se calcula con las palabras
 * crudas (sin quitar stopwords).
 */
function asksForSchedule(allWords: string[]): boolean {
  return allWords.some((w) => SCHEDULE_INTENT_WORDS.has(w));
}

/**
 * Extrae los nombres de médicos presentes en las `key`s de plantillas
 * ("cita reservada dra cindy vasquez" → {cindy, vasquez}).
 * Esos nombres son intención de reserva, no conceptos de la Knowledge Base.
 */
function collectDoctorNamesFromKeys(items: KnowledgeSearchItem[]): Set<string> {
  const names = new Set<string>();
  for (const item of items) {
    if (!item.key.toLowerCase().startsWith("cita reservada")) continue;
    for (const w of significantWords(item.key)) {
      if (w === "cita" || w === "reservada" || STOPWORDS.has(w)) continue;
      if (!isProperNameWord(w)) continue; // ignora dr/dra
      names.add(w);
      names.add(w.replace(/z/g, "s")); // tolerancia vasquez/vazquez
    }
  }
  return names;
}

/**
 * Conceptos canónicos de la KB (términos de `key` + `aliases`), excluyendo
 * nombres de médicos y palabras de relleno. Un término aquí significa que la
 * consulta con contenido real sí debe resolverse contra la Knowledge Base.
 */
function collectKnowledgeConcepts(items: KnowledgeSearchItem[]): Set<string> {
  const doctorNames = collectDoctorNamesFromKeys(items);
  const reservedWords = new Set(["cita", "reservada"]);
  const concepts = new Set<string>();

  // Conserva también la forma s→z de los nombres para que "vazquez" (alias)
  // se reconozca como nombre de médico y no como concepto.
  const isDoctorName = (w: string) =>
    doctorNames.has(w) || doctorNames.has(w.replace(/z/g, "s"));

  for (const item of items) {
    const text = normalizeText([item.key, item.aliases.join(" ")].join(" "));
    for (const w of text.split(" ")) {
      if (!w || STOPWORDS.has(w) || CONNECTOR_WORDS.has(w)) continue;
      if (reservedWords.has(w) || isDoctorName(w)) continue;
      concepts.add(w);
    }
  }
  for (const w of KNOWN_CONCEPT_WORDS) concepts.add(w);
  return concepts;
}

interface ScoredItem {
  item: KnowledgeSearchItem;
  score: number;
}

function scoreItem(item: KnowledgeSearchItem, qNorm: string, qLoose: string, qCompact: string, words: string[]): number {
  const keyNorm = normalizeText(item.key);
  const keyLoose = looseText(item.key);
  const keyCompact = compactText(item.key);

  const aliasesNorm = item.aliases.map(normalizeText);
  const aliasesLoose = item.aliases.map(looseText);

  // Texto de búsqueda agregado (key + aliases + title) para coincidencia por palabras.
  const searchText = normalizeText(
    [item.key, ...item.aliases, item.title].join(" "),
  );

  // 1) Clave exacta.
  if (qNorm === keyNorm) return 100;
  if (qLoose === keyLoose) return 95;

  // 2) Alias exacto.
  if (aliasesNorm.includes(qNorm)) return 90;
  if (aliasesLoose.includes(qLoose)) return 85;

  // 3) Clave compacta (ecodoppler == eco doppler).
  if (qCompact.length >= 4 && keyCompact.length >= 4 && keyCompact.includes(qCompact)) {
    return 80;
  }

  // 4) Subcadena de la consulta en el texto agregado.
  if (qNorm.length >= 4 && searchText.includes(qNorm)) {
    return 75;
  }

  // 5) Coincidencia por palabras. Exigimos al menos MIN_WORDS_FOR_WORD_MATCH
  //    palabras significativas para evitar falsos positivos por un solo nombre
  //    (p. ej. "cindy" dentro del título de la plantilla de indicaciones).
  if (words.length < MIN_WORDS_FOR_WORD_MATCH) return 0;
  const matched = words.filter((w) => searchText.includes(w));
  if (matched.length < MIN_WORDS_FOR_WORD_MATCH) return 0;
  if (matched.length === words.length) return 60; // todas las palabras

  // Coincidencia parcial: si la mayor parte de las palabras de la consulta son
  // relleno ("dias", "atiende", "que"...) y solo el nombre coincide, no hay
  // información real que responder → 0 (evita falsos positivos como
  // "qué días atiende la Dra. Cindy" devolviendo la plantilla de indicaciones).
  if (matched.length * 2 < words.length) return 0;
  return 30 + matched.length * 8;
}

/**
 * Busca el KnowledgeItem más relevante para `query`.
 * Devuelve `{ found: true, ... }` o `{ found: false, message }`.
 */
export function searchKnowledge(
  items: KnowledgeSearchItem[],
  query: string,
): KnowledgeSearchResult {
  const q = query ?? "";
  if (!q.trim()) {
    return { found: false, message: "Consulta vacía." };
  }

  const qNorm = normalizeText(q);
  const qLoose = looseText(q);
  const qCompact = compactText(q);
  const allWords = significantWords(q);
  const words = allWords.filter((w) => !STOPWORDS.has(w));

  // Si la consulta pide horarios/días de atención y solo nombra a médicos
  // (sin términos de la KB), se trata de "¿qué días atiende la Dra. X?": la
  // Knowledge Base no tiene esa información. Evita devolver la plantilla
  // "cita reservada ..." ante esa pregunta (los turnos viven en /api/v1/doctors).
  const knownConcepts = collectKnowledgeConcepts(items);
  const hasRealConcept = words.some(
    (w) => !SCHEDULE_INTENT_WORDS.has(w) && knownConcepts.has(w),
  );
  if (asksForSchedule(allWords) && !hasRealConcept) {
    const doctorNames = collectDoctorNamesFromKeys(items);
    const contentWords = allWords.filter(
      (w) => !SCHEDULE_INTENT_WORDS.has(w) && !STOPWORDS.has(w) && !CONNECTOR_WORDS.has(w),
    );
    const onlyDoctorName =
      contentWords.length > 0 &&
      contentWords.every((w) => doctorNames.has(w) || doctorNames.has(w.replace(/z/g, "s")));
    if (onlyDoctorName) {
      return {
        found: false,
        message:
          "No hay información de horarios en la base de conocimiento. " +
          "Los turnos de cada doctor se consultan en /api/v1/doctors.",
      };
    }
  }

  let best: ScoredItem | null = null;

  for (const item of items) {
    const score = scoreItem(item, qNorm, qLoose, qCompact, words);
    if (score <= 0) continue;

    if (
      !best ||
      score > best.score ||
      // Desempate: mayor score gana; a igual score, clave más corta (más específica).
      (score === best.score && item.key.length < best.item.key.length)
    ) {
      best = { item, score };
    }
  }

  if (!best || best.score < FOUND_THRESHOLD) {
    return {
      found: false,
      message: "No se encontró información para la consulta.",
    };
  }

  return {
    found: true,
    key: best.item.key,
    title: best.item.title,
    description: best.item.description,
    media_type: best.item.mediaType,
    media_url: best.item.mediaUrl,
    score: best.score,
  };
}
