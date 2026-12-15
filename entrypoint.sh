#!/bin/sh
# entrypoint.sh — Arranque del contenedor Vascuvital Platform.
# 1. Aplica migraciones de Prisma (migrate deploy).
# 2. Ejecuta el seed (NO destructivo — solo crea datos faltantes, respeta
#    ediciones hechas desde el panel).
# 3. Inicia el servidor Next.js.
set -e

cd /app

echo "=== Vascuvital Platform — Iniciando ==="

echo "→ Aplicando migraciones de Prisma..."
prisma migrate deploy --schema=/app/prisma/schema.prisma

echo "→ Ejecutando seed (no destructivo)..."
tsx prisma/seed.ts || echo "  (seed omitido o ya aplicado)"

echo "→ Iniciando servidor Next.js..."
exec node server.js
