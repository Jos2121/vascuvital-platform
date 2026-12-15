// GET /api/v1/knowledge?q=... SPEC.md §5.
// Búsqueda normalizada por key, aliases y palabras. Respuesta 200:
//   Con media: { found, key, media_tag } — etiqueta [MEDIA:...] armada lista
//              para que el LLM la copie textual (sin description/media_url
//              separados, para minimizar tokens y evitar parafraseo).
//   Sin media: { found, key, description } — texto plano para citar.
// Si no se encuentra: { found: false, message }.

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

  // Respuesta optimizada para LLMs pequeños:
  // - Si hay media (image/video/audio): devuelve SOLO `media_tag` (la etiqueta
  //   ya armada lista para copiar). Omite description/media_type/media_url
  //   para reducir tokens y evitar que el LLM "se maree" con texto largo
  //   e intente parafrasear/resumir (causa del bug donde el agente devolvía \n).
  // - Si NO hay media: devuelve `description` (texto plano para que el LLM
  //   lo cite) sin la etiqueta.
  if (result.media_type && result.media_url) {
    return NextResponse.json({
      found: true,
      key: result.key,
      media_tag: buildMediaTag(result.media_type, result.media_url, result.description),
    });
  }

  return NextResponse.json({
    found: true,
    key: result.key,
    description: result.description,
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
