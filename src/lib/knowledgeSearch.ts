// src/lib/knowledgeSearch.ts
// Búsqueda normalizada en la Knowledge Base. SPEC.md §3:
//  - Quitar tildes, pasar a minúsculas.
//  - Tolerar variantes comunes (vasquez/vazquez → s/z; ecodoppler/eco doppler).
//  - Buscar por `key` y `aliases`, con scoring por clave exacta, alias exacto
//    y coincidencia por palabras.
//
// Lógica PURA y determinista (sin DB) para facilitar tests unitarios.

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

/** Quita tildes/diacríticos (NFD + elimina combining marks). */
function stripDiacritics(s: string): string {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

/** Normaliza: sin tildes, minúsculas, espacios colapsados. */
function normalize(s: string): string {
  return stripDiacritics(s).toLowerCase().replace(/\s+/g, " ").trim();
}

/** Forma "loose": normaliza + tolerancia s/z (z → s). */
function loose(s: string): string {
  return normalize(s).replace(/z/g, "s");
}

/** Forma "compact": normaliza + sin espacios (ecodoppler == eco doppler). */
function compact(s: string): string {
  return normalize(s).replace(/\s+/g, "");
}

/** Palabras significativas (longitud >= 3) de la consulta. */
function significantWords(s: string): string[] {
  return normalize(s)
    .split(" ")
    .filter((w) => w.length >= 3);
}

interface ScoredItem {
  item: KnowledgeSearchItem;
  score: number;
}

function scoreItem(item: KnowledgeSearchItem, qNorm: string, qLoose: string, qCompact: string, words: string[]): number {
  const keyNorm = normalize(item.key);
  const keyLoose = loose(item.key);
  const keyCompact = compact(item.key);

  const aliasesNorm = item.aliases.map(normalize);
  const aliasesLoose = item.aliases.map(loose);

  // Texto de búsqueda agregado (key + aliases + title) para coincidencia por palabras.
  const searchText = normalize(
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

  // 5) Coincidencia por palabras.
  if (words.length === 0) return 0;
  const matched = words.filter((w) => searchText.includes(w));
  if (matched.length === 0) return 0;
  if (matched.length === words.length) return 60; // todas las palabras
  return 30 + matched.length * 8; // coincidencia parcial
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

  const qNorm = normalize(q);
  const qLoose = loose(q);
  const qCompact = compact(q);
  const words = significantWords(q);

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
