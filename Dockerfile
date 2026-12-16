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

# IMPORTANTE: Next.js ya incluye en `.next/standalone` lo mínimo para Prisma:
#   - node_modules/.prisma/client  (cliente generado + motor + runtime/library.js)
#   - node_modules/@prisma/client  (shim default.js + package.json)
# Copiar el paquete @prisma completo (~80-110 MB) o volver a copiar .prisma
# (~20 MB duplicados) solo engorda la imagen sin aportar nada en runtime.
# El seed (tsx + @prisma/client) y el servidor usan esa copia trazada.

# Copia bcryptjs (lo usa prisma/seed.ts; el standalone de Next.js a veces no lo
# incluye porque el seed se ejecuta fuera del bundle).
COPY --from=builder /app/node_modules/bcryptjs ./node_modules/bcryptjs

# Copia el entrypoint y le da permisos de ejecución.
COPY entrypoint.sh ./entrypoint.sh
RUN chmod +x ./entrypoint.sh

# Instala prisma CLI, tsx y bcryptjs en un directorio aislado para no chocar con el
# output standalone de Next.js (que no tiene package.json completo y rompe
# `npm install`). Luego enlaza los binarios al PATH del contenedor.
# bcryptjs se incluye porque prisma/seed.ts lo importa, y tsx (en /opt/tools)
# no puede resolverlo desde /app/node_modules.
RUN mkdir -p /opt/tools \
  && cd /opt/tools \
  && echo '{"name":"tools","version":"1.0.0","private":true}' > package.json \
  && npm install --omit=dev --no-package-lock prisma@6.19.3 tsx@4.23.15 bcryptjs@3.0.3 \
  && ln -sf /opt/tools/node_modules/.bin/prisma /usr/local/bin/prisma \
  && ln -sf /opt/tools/node_modules/.bin/tsx /usr/local/bin/tsx

# Asegura que el usuario nextjs pueda escribir/leer todo lo necesario.
RUN chown -R nextjs:nodejs /app

USER nextjs

# EasyPanel asigna el puerto (normalmente 80). No fijamos PORT aquí para que
# la app escuche en el puerto que EasyPanel le asigne via env.
ENV HOSTNAME="0.0.0.0"
# Permite que tsx (en /opt/tools) encuentre las dependencias de la app (bcryptjs, etc.).
ENV NODE_PATH=/app/node_modules

EXPOSE 3000

# Healthcheck dinámico: usa el puerto que EasyPanel haya asignado ($PORT).
HEALTHCHECK --interval=30s --timeout=10s --start-period=20s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider "http://127.0.0.1:${PORT:-3000}/api/health" || exit 1

CMD ["./entrypoint.sh"]
