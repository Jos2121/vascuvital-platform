// GET /api/auth/me — Devuelve el usuario de la sesión actual.
import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json(
      { error: "Unauthorized", message: "No hay sesión activa." },
      { status: 401 },
    );
  }
  return NextResponse.json({
    ok: true,
    user: { id: session.sub, email: session.email, name: session.name },
  });
}
