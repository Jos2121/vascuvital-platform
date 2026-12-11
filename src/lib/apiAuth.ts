// src/lib/apiAuth.ts
// Validación del header `X-API-Key` contra process.env.N8N_API_KEY de forma
// timing-safe (crypto.timingSafeEqual). SPEC.md §5: autenticación obligatoria
// en /api/v1/*. Si la clave no está configurada en el servidor → denegar todo
// (fail-closed). Devuelve un 401 JSON limpio si falta o es inválida.

import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";

/**
 * Compara dos strings en tiempo constante (timing-safe).
 * Si las longitudes difieren, devuelve false (la diferencia de longitud ya es
 * información que se filtra, pero el contenido no se filtra).
 */
function safeEqual(a: string, b: string): boolean {
  const aBuf = Buffer.from(a, "utf8");
  const bBuf = Buffer.from(b, "utf8");
  if (aBuf.length !== bBuf.length) return false;
  return timingSafeEqual(aBuf, bBuf);
}

/** ¿Hay una N8N_API_KEY configurada en el servidor? */
export function isApiKeyConfigured(): boolean {
  return !!process.env.N8N_API_KEY && process.env.N8N_API_KEY.length > 0;
}

/** Valida la clave proporcionada contra la configurada (timing-safe). */
export function isValidApiKey(provided: string | null | undefined): boolean {
  const expected = process.env.N8N_API_KEY;
  // Fail-closed: sin clave configurada → denegar todo.
  if (!expected || expected.length === 0) return false;
  if (!provided || provided.length === 0) return false;
  return safeEqual(provided, expected);
}

/**
 * Guard de autenticación para Route Handlers.
 * Devuelve `null` si la petición es válida, o una `NextResponse` 401 lista
 * para retornar si no lo es.
 *
 * Uso:
 *   const auth = requireApiKey(req);
 *   if (auth) return auth;
 */
export function requireApiKey(req: Request): NextResponse | null {
  const provided = req.headers.get("x-api-key");
  if (!isValidApiKey(provided)) {
    return NextResponse.json(
      {
        error: "Unauthorized",
        message: "Falta o es inválido el header `X-API-Key`.",
      },
      { status: 401 },
    );
  }
  return null;
}
