// src/lib/adminAuth.ts
// Helper de autorización para /api/admin/* usando la sesión JWT (cookie).
import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";

/** Devuelve null si hay sesión válida, o 401 si no. */
export async function requireSession(): Promise<NextResponse | null> {
  const session = await getSession();
  if (!session) {
    return NextResponse.json(
      { error: "Unauthorized", message: "Sesión inválida o expirada." },
      { status: 401 },
    );
  }
  return null;
}
