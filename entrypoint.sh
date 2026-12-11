#!/bin/sh
# entrypoint.sh — Arranque del contenedor Vascuvital Platform.
# 1. Aplica migraciones de Prisma (migrate deploy).
# 2. Ejecuta el seed (idempotente con upsert/deleteMany — no sobreescribe
#    cambios hechos por el usuario en el panel).
# 3. Inicia el servidor Next.js.
set -e

echo "=== Vascuvital Platform — Iniciando ==="

echo "→ Aplicando migraciones de Prisma..."
npx prisma migrate deploy

echo "→ Ejecutando seed (idempotente)..."
npx tsx prisma/seed.ts || echo "  (seed omitido o ya aplicado)"

echo "→ Iniciando servidor Next.js..."
exec node server.js
