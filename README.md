# Vascuvital Platform

Plataforma web administrativa y API REST para el consultorio **Vascuvital Cirugía Cardiovascular** (Lima, Perú). CRM de pacientes, agenda con FullCalendar, base de conocimiento y API REST v1 para integración con n8n.

## Stack

- **Framework:** Next.js 15 (App Router) + TypeScript strict
- **Base de datos:** PostgreSQL 16 + Prisma ORM
- **Validación y Fechas:** Zod + Luxon (`America/Lima`, UTC-5)
- **UI:** Tailwind CSS + shadcn/ui + FullCalendar + lucide-react
- **Tests:** Vitest
- **Despliegue:** Docker multi-etapa (`output: "standalone"`) para EasyPanel

## Variables de entorno

Copia `.env.example` a `.env` y completa los valores:

| Variable | Descripción | Ejemplo |
|---|---|---|
| `DATABASE_URL` | Connection string de PostgreSQL | `postgresql://postgres:postgres@localhost:5432/vascuvital?schema=public` |
| `ADMIN_EMAIL` | Email del admin inicial (creado por el seed) | `admin@vascuvital.com` |
| `ADMIN_PASSWORD` | Password del admin inicial | `AdminVascuvital2026!` |
| `N8N_API_KEY` | Clave para autenticar `/api/v1/*` (header `X-API-Key`) | (cualquier string seguro) |
| `AUTH_SECRET` | Secreto para firmar cookies JWT del panel (mín. 16 chars) | (string aleatorio) |
| `TELEGRAM_BOT_TOKEN` | Token del bot de Telegram (opcional) | |
| `TELEGRAM_CHAT_ID` | Chat ID de Telegram (opcional) | |
| `TZ` | Zona horaria | `America/Lima` |

## Desarrollo local

```bash
# 1. Instalar dependencias
npm install

# 2. Generar cliente de Prisma
npx prisma generate

# 3. Crear la base de datos y aplicar migraciones (requiere PostgreSQL corriendo)
npx prisma migrate deploy

# 4. Ejecutar el seed (idempotente)
npx tsx prisma/seed.ts

# 5. Iniciar el servidor de desarrollo
npm run dev
```

Abrir [http://localhost:3000](http://localhost:3000) → redirige a `/login`.

## Pruebas

```bash
# Tests unitarios
npm test

# Verificación de tipos
npx tsc --noEmit

# Build de producción
npm run build
```

## Docker (pruebas locales con docker-compose)

```bash
# Levanta PostgreSQL + la app
docker compose up --build

# La app queda en http://localhost:3000
```

El `docker-compose.yml` está pensado solo para pruebas locales. En producción se despliega vía **EasyPanel**, que gestiona PostgreSQL por separado.

## Despliegue en EasyPanel

1. Crear una aplicación desde el repositorio Git.
2. El `Dockerfile` multi-etapa construye la imagen optimizada (`output: "standalone"`).
3. Configurar las variables de entorno (ver tabla arriba) en el panel de EasyPanel.
4. EasyPanel asigna el dominio y el puerto. La app escucha en `0.0.0.0:3000`.
5. Al arrancar, el `entrypoint.sh` ejecuta automáticamente:
   - `npx prisma migrate deploy` (aplica migraciones pendientes)
   - `npx tsx prisma/seed.ts` (semilla idempotente — no sobreescribe cambios del panel)
   - `node server.js` (servidor Next.js)

El `HEALTHCHECK` apunta a `/api/health` (verifica conexión a PostgreSQL con `SELECT 1`).

## Estructura del proyecto

```
prisma/              # schema.prisma, migraciones y seed
src/lib/             # prisma, auth, timezone, apiAuth, knowledgeSearch, telegram
src/services/        # availabilityService (motor de slots)
src/app/api/         # /api/v1/* (n8n) + /api/admin/* (panel) + /api/auth/* + /api/health
src/app/(panel)/     # 5 páginas: calendar, patients, schedules, knowledge, settings
src/components/      # UI (shadcn) + componentes del panel
tests/               # availability + knowledge (Vitest)
```
