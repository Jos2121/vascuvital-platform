# Dockerfile — Vascuvital Platform (multi-etapa, optimizado para EasyPanel).
# SPEC.md §2: Docker multi-etapa con output: "standalone".
# Etapas: deps → builder → runner.

# ── Etapa 1: Dependencias ─────────────────────────────────────────────────────
FROM node:20-alpine AS deps
RUN apk add --no-cache libc6-compat
WORKDIR /app

COPY package.json package-lock.json ./
# Instala todo (incluye devDeps para el build de Next.js).
RUN npm ci

# ── Etapa 2: Builder ──────────────────────────────────────────────────────────
FROM node:20-alpine AS builder
WORKDIR /app

COPY --from=deps /app/node_modules ./node_modules
COPY . .

# Genera el cliente de Prisma antes del build.
RUN npx prisma generate

# Variables de entorno de build (Next.js las necesita en compile-time para algunas).
ENV NEXT_TELEMETRY_DISABLED=1

RUN npm run build

# ── Etapa 3: Runner (producción) ──────────────────────────────────────────────
FROM node:20-alpine AS runner
WORKDIR /app

RUN apk add --no-cache openssl tzdata

# Zona horaria del consultorio.
ENV TZ=America/Lima
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1

# Crea usuario no-root.
RUN addgroup --system --gid 1001 nodejs \
  && adduser --system --uid 1001 nextjs

# Copia el output standalone de Next.js.
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public

# Copia Prisma (schema, migraciones y seed) para migrar/sembrar al arrancar.
COPY --from=builder /app/prisma ./prisma

# Copia el cliente de Prisma generado (lo necesita el runtime).
COPY --from=builder /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=builder /app/node_modules/@prisma ./node_modules/@prisma

# Copia el entrypoint y le da permisos de ejecución.
COPY entrypoint.sh ./entrypoint.sh
RUN chmod +x ./entrypoint.sh

# El standalone de Next.js no incluye prisma/tsx; los instalamos mínimamente.
RUN npm install --omit=dev prisma tsx @prisma/client

# Asegura que el usuario nextjs pueda escribir/leer todo lo necesario.
RUN chown -R nextjs:nodejs /app

USER nextjs

EXPOSE 3000

ENV PORT=3000
ENV HOSTNAME="0.0.0.0"

HEALTHCHECK --interval=30s --timeout=10s --start-period=20s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://127.0.0.1:3000/api/health || exit 1

CMD ["./entrypoint.sh"]
