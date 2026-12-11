// src/lib/auth.ts
// Autenticación del panel web con JWT firmado (HS256) en cookie httpOnly.
// SPEC.md §6: sesión JWT en cookie httpOnly firmada con AUTH_SECRET.
// Usuario admin inicial creado desde ADMIN_EMAIL/ADMIN_PASSWORD en el seed.

import { SignJWT, jwtVerify, type JWTPayload } from "jose";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";

const COOKIE_NAME = "vascuvital_session";
const ALG = "HS256";
const ISSUER = "vascuvital-platform";
const MAX_AGE_SECONDS = 60 * 60 * 24 * 7; // 7 días

function getSecret(): Uint8Array {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error("AUTH_SECRET no configurado o demasiado corto (mín. 16 caracteres).");
  }
  return new TextEncoder().encode(secret);
}

export interface SessionPayload extends JWTPayload {
  sub: string; // user id
  email: string;
  name: string;
}

/** Crea el JWT y devuelve el valor a guardar en la cookie. */
export async function createSession(user: {
  id: string;
  email: string;
  name: string;
}): Promise<string> {
  return new SignJWT({ email: user.email, name: user.name })
    .setProtectedHeader({ alg: ALG })
    .setSubject(user.id)
    .setIssuedAt()
    .setIssuer(ISSUER)
    .setExpirationTime(`${MAX_AGE_SECONDS}s`)
    .sign(getSecret());
}

/** Verifica un token y devuelve el payload, o null si es inválido/expirado. */
export async function verifySession(token: string | undefined): Promise<SessionPayload | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, getSecret(), { issuer: ISSUER });
    return payload as SessionPayload;
  } catch {
    return null;
  }
}

/** ¿La cookie de sesión contiene un JWT válido? (para Server Components). */
export async function getSession(): Promise<SessionPayload | null> {
  const token = (await cookies()).get(COOKIE_NAME)?.value;
  return verifySession(token);
}

/** Cookie set helper (para el route handler de login). */
export const SESSION_COOKIE = COOKIE_NAME;
export const SESSION_MAX_AGE = MAX_AGE_SECONDS;

/** Verifica email/password contra la DB. Devuelve el usuario o null. */
export async function verifyCredentials(email: string, password: string) {
  // Importación dinámica para evitar cargar Prisma en el módulo de auth puro.
  const { prisma } = await import("@/lib/prisma");
  const user = await prisma.user.findUnique({ where: { email: email.toLowerCase().trim() } });
  if (!user) return null;
  const ok = await bcrypt.compare(password, user.passwordHash);
  return ok ? user : null;
}
