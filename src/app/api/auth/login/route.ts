// POST /api/auth/login — Inicia sesión del admin. SPEC.md §6.
import { NextResponse } from "next/server";
import { z } from "zod";
import { createSession, verifyCredentials, SESSION_COOKIE, SESSION_MAX_AGE } from "@/lib/auth";

export const dynamic = "force-dynamic";

const Body = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export async function POST(req: Request) {
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return NextResponse.json({ error: "Bad Request", message: "Body JSON inválido." }, { status: 400 });
  }

  const parsed = Body.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Bad Request", message: "Credenciales inválidas.", details: parsed.error.issues },
      { status: 400 },
    );
  }

  const user = await verifyCredentials(parsed.data.email, parsed.data.password);
  if (!user) {
    return NextResponse.json(
      { error: "Unauthorized", message: "Email o contraseña incorrectos." },
      { status: 401 },
    );
  }

  const token = await createSession({ id: user.id, email: user.email, name: user.name });

  const res = NextResponse.json({
    ok: true,
    user: { id: user.id, email: user.email, name: user.name },
  });
  res.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: SESSION_MAX_AGE,
    path: "/",
  });
  return res;
}
