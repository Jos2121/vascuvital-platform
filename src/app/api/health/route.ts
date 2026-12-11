// GET /api/health (público). SPEC.md §5.
// Verifica conexión a PostgreSQL con `SELECT 1`.

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

// Nunca prerender: depende de la DB en runtime.
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return NextResponse.json({
      ok: true,
      db: "connected",
      timezone: "America/Lima",
    });
  } catch (e) {
    console.error("[health] DB no disponible:", e);
    return NextResponse.json(
      {
        ok: false,
        db: "disconnected",
        timezone: "America/Lima",
        error: "No se pudo conectar a PostgreSQL.",
      },
      { status: 503 },
    );
  }
}
