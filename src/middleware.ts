// src/middleware.ts
// Protege todas las rutas del panel web y /api/admin/* con verificación de
// sesión JWT. Rutas públicas: /login, /api/auth/*, /api/health, /api/v1/*.
// SPEC.md §6.

import { NextResponse, type NextRequest } from "next/server";
import { jwtVerify } from "jose";

const COOKIE_NAME = "vascuvital_session";
const ISSUER = "vascuvital-platform";

// Rutas del panel que requieren sesión.
const PROTECTED_PAGE_PREFIXES = [
  "/calendar",
  "/patients",
  "/schedules",
  "/knowledge",
  "/settings",
];

// Rutas que NO requieren sesión.
const PUBLIC_PATHS = new Set<string>(["/", "/login"]);
const PUBLIC_PREFIXES = [
  "/api/auth",
  "/api/health",
  "/api/v1",
  "/_next",
  "/favicon",
];

function isPublic(path: string): boolean {
  if (PUBLIC_PATHS.has(path)) return true;
  if (PROTECTED_PAGE_PREFIXES.some((p) => path === p || path.startsWith(p + "/"))) {
    return false;
  }
  if (path === "/api/admin" || path.startsWith("/api/admin/")) return false;
  if (path.startsWith("/api/")) return true; // resto de API pública (valida su propia auth)
  if (PUBLIC_PREFIXES.some((p) => path.startsWith(p))) return true;
  // Archivos estáticos de /public (imágenes, iconos, fuentes, etc.).
  if (/\.(?:svg|png|jpe?g|gif|webp|avif|ico|css|js|map|txt|xml|json|webmanifest|woff2?|ttf|otf)$/i.test(path)) {
    return true;
  }
  return false;
}

function getSecret(): Uint8Array | null {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 16) return null;
  return new TextEncoder().encode(secret);
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // Si la ruta es pública, no interrumpir.
  if (isPublic(pathname)) {
    return NextResponse.next();
  }

  // Páginas protegidas: redirigen a /login.
  // API admin: devuelven 401 JSON.
  const token = req.cookies.get(COOKIE_NAME)?.value;
  const isApi = pathname.startsWith("/api/admin");

  let valid = false;
  const secret = getSecret();
  if (token && secret) {
    try {
      await jwtVerify(token, secret, { issuer: ISSUER });
      valid = true;
    } catch {
      valid = false;
    }
  }

  if (valid) return NextResponse.next();

  if (isApi) {
    return NextResponse.json(
      { error: "Unauthorized", message: "Sesión inválida o expirada." },
      { status: 401 },
    );
  }

  const loginUrl = req.nextUrl.clone();
  loginUrl.pathname = "/login";
  loginUrl.searchParams.set("redirect", pathname);
  return NextResponse.redirect(loginUrl);
}

export const config = {
  // Evita que el middleware corra en assets estáticos.
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
