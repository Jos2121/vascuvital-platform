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
  return NextResponse.json({
    found: true,
    key: result.key,
    description: result.description,
    media_type: result.media_type,
    media_url: result.media_url,
  });
}
