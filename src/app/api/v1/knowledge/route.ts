// GET /api/v1/knowledge?q=... SPEC.md §5.
// Búsqueda normalizada por key, aliases y palabras. Respuesta 200:
// { found: true, key, description, media_type, media_url } o
// { found: false, message }.

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiKey } from "@/lib/apiAuth";
import { searchKnowledge } from "@/lib/knowledgeSearch";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const auth = requireApiKey(req);
  if (auth) return auth;

  const url = new URL(req.url);
  const q = url.searchParams.get("q");

  if (!q || !q.trim()) {
    return NextResponse.json(
      { error: "Bad Request", message: "El parámetro `q` es obligatorio." },
      { status: 400 },
    );
  }

  const items = await prisma.knowledgeItem.findMany({
    where: { isActive: true },
  });

  const result = searchKnowledge(items, q);

  if (!result.found) {
    return NextResponse.json(result, { status: 200 });
  }

  // Forma exacta del contrato SPEC (sin campos internos).
  // Incluye `media_tag`: la etiqueta [MEDIA: ...] ya armada lista para que
  // el agente la copie textual en su respuesta, evitando que el LLM tenga
  // que construirla (fuente común de errores con descripciones largas).
  return NextResponse.json({
    found: true,
    key: result.key,
    description: result.description,
    media_type: result.media_type,
    media_url: result.media_url,
    media_tag: buildMediaTag(result.media_type, result.media_url, result.description),
  });
}

/** Construye la etiqueta [MEDIA: tipo | URL: url | TEXTO: descripcion] lista para copiar. */
function buildMediaTag(
  mediaType: "image" | "video" | "audio" | null,
  mediaUrl: string | null,
  description: string,
): string | null {
  if (!mediaType || !mediaUrl) return null;
  if (mediaType === "audio") {
    return `[MEDIA: audio | URL: ${mediaUrl} | TEXTO: -]`;
  }
  return `[MEDIA: ${mediaType} | URL: ${mediaUrl} | TEXTO: ${description}]`;
}
