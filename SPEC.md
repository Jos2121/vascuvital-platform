# SPEC.md — Plataforma Vascuvital (CRM + Agenda + API para n8n)

## 1. Objetivo
Plataforma web administrativa y API REST para el consultorio **Vascuvital Cirugía Cardiovascular** (Lima, Perú). Reemplaza Google Sheets, Google Calendar y los nodos JS de horarios/plantillas usados por un agente de WhatsApp en n8n.

## 2. Stack Obligatorio
- **Framework:** Next.js 15 (App Router) + TypeScript strict.
- **Base de datos:** PostgreSQL 16 + Prisma ORM.
- **Validación y Fechas:** Zod + Luxon (zona horaria fija `America/Lima`, UTC-5). Prohibido usar `new Date("YYYY-MM-DD")` sin zona horaria explícita.
- **UI:** Tailwind CSS + shadcn/ui + FullCalendar (`@fullcalendar/react`, `daygrid`, `timegrid`, `interaction`).
- **Tests:** Vitest.
- **Despliegue:** Docker multi-etapa (`output: "standalone"`) optimizado para EasyPanel.

## 3. Reglas de Negocio (Vascuvital)
- **Zona horaria:** `America/Lima` (UTC-5).
- **Duración de cita:** 20 minutos exactos (configurable por doctor, default `20`).
- **Doctores semilla:**
  1. `Dr. Carlos Quispe Vizcarra` (slug: `dr-carlos-quispe`, imagen reserva: `https://imagenes.inspiramkt.agency/vascuvital0001.jpg`)
     - Lunes (`1`): 18:00 - 20:00 (Noche)
     - Miércoles (`3`): 08:00 - 12:00 (Mañana) y 19:00 - 21:00 (Noche)
     - Viernes (`5`): 08:00 - 12:00 (Mañana)
     - Sábado (`6`): 19:00 - 21:00 (Noche)
  2. `Dra. Cindy Vásquez Marzano` (slug: `dra-cindy-vasquez`, imagen reserva: `https://imagenes.inspiramkt.agency/vascuvital0002.jpg`)
     - Viernes (`5`): 16:00 - 19:00 (Tarde)
- **Días sin atención regular:** Domingos (`0`), Martes (`2`), Jueves (`4`).
- **Feriados semilla (Perú 2026):** `2026-06-29`, `2026-07-23`, `2026-07-28`, `2026-07-29`, `2026-08-30`, `2026-10-08`, `2026-11-01`, `2026-12-08`, `2026-12-25`.
- **Bloqueo físico de traslapes:** En PostgreSQL, habilitar extensión `btree_gist` y agregar un constraint `EXCLUDE USING gist` en `appointments` sobre `(doctor_id WITH =, tstzrange(start_at, end_at) WITH &&) WHERE (status = 'CONFIRMED')`.
- **Búsqueda normalizada en Knowledge Base:** Quitar tildes, pasar a minúsculas, tolerar variantes comunes (ej. `vasquez`/`vazquez`, `ecodoppler`/`eco doppler`) y buscar por `key` y `aliases`.

## 4. Esquema de Base de Datos (PostgreSQL / Prisma)
1. `User`: `id`, `email` (unique), `passwordHash`, `name`, `role` (`ADMIN`), `createdAt`.
2. `Patient`: `id`, `waId` (unique, string numérico sin `+`), `whatsappName`, `fullName`, `attentionMode` (`IA` | `HUMANO`, default `IA`), `nextAppointmentAt` (DateTime?), `followup1` (default `"Pendiente"`), `followup2` (default `"Pendiente"`), `followup3` (default `"Pendiente"`), `reminderStatus` (default `"Pendiente"`), `notes`, `createdAt`, `updatedAt`.
3. `Doctor`: `id`, `slug` (unique), `name`, `specialty`, `slotDurationMin` (default `20`), `bookingTemplateKey`, `colorHex`, `isActive` (default `true`).
4. `DoctorSchedule`: `id`, `doctorId` (FK), `dayOfWeek` (0-6), `startTime` (`"HH:mm"`), `endTime` (`"HH:mm"`), `shiftLabel` (`"Mañana"` | `"Tarde"` | `"Noche"`), `isActive` (default `true`).
5. `ScheduleException`: `id`, `date` (`"YYYY-MM-DD"`), `doctorId` (FK nullable; null = aplica a todo el consultorio), `type` (`HOLIDAY` | `DAY_OFF` | `CUSTOM_SHIFT`), `startTime` (nullable), `endTime` (nullable), `reason`.
6. `Appointment`: `id`, `patientId` (FK), `doctorId` (FK), `startAt` (DateTime), `endAt` (DateTime), `status` (`CONFIRMED` | `CANCELLED` | `COMPLETED` | `NO_SHOW`, default `CONFIRMED`), `source` (`WHATSAPP_AI` | `WEB_MANUAL`), `notes`, `createdAt`, `updatedAt`.
7. `KnowledgeItem`: `id`, `key` (unique), `aliases` (`String[]`), `title`, `description` (Text), `mediaType` (`"image"` | `"video"` | `"audio"` | null), `mediaUrl` (nullable), `isActive` (default `true`).
8. `AppSetting`: `key` (unique), `value` (Text), `updatedAt` (para alertas de Telegram opcionales y configuración general).

## 5. Contratos API REST v1 (Consumo desde n8n)
Autenticación obligatoria en `/api/v1/*`: header `X-API-Key` comparado de forma segura (timing-safe) contra `process.env.N8N_API_KEY`.

- `GET /api/health` (público): Verifica conexión a PostgreSQL (`SELECT 1`). Devuelve `200 { ok: true, db: "connected", timezone: "America/Lima" }`.
- `POST /api/v1/patients/resolve`
  - Body: `{ wa_id: string, whatsapp_name?: string }`
  - Lógica: Limpia `+` de `wa_id`. Hace `upsert`. Si es nuevo, crea con `attentionMode: "IA"`. Si existe, actualiza `whatsappName` si llegó uno no vacío.
  - Respuesta `200`: `{ patient_id, wa_id, attention_mode, full_name, is_new }`.
- `GET /api/v1/availability?date=YYYY-MM-DD&doctor_id=...`
  - Lógica: Calcula los slots exactos de 20 min en `America/Lima` para `date` cruzando `DoctorSchedule`, `ScheduleException` y `Appointment (CONFIRMED)`. Nunca ofrece horarios que ya pasaron si `date` es hoy. Si `date` no tiene cupos o no hay atención, devuelve automáticamente `next_available_dates` (los próximos 3 días con al menos 1 slot libre).
  - Respuesta `200`:
    ```json
    {
      "date": "2026-12-16",
      "day_of_week": "Miércoles",
      "status": "AVAILABLE",
      "reason": null,
      "shifts": [
        {
          "doctor_id": "...",
          "doctor_name": "Dr. Carlos Quispe Vizcarra",
          "shift_label": "Mañana",
          "slots": ["08:00", "08:20", "08:40"]
        }
      ],
      "next_available_dates": []
    }
    ```
- `POST /api/v1/appointments`
  - Body: `{ wa_id: string, patient_name: string, date: "YYYY-MM-DD", start_time: "HH:mm", doctor_id?: string, auto_handoff?: boolean, notes?: string }`
  - Lógica:
    1. Si no llega `doctor_id`, infiere automáticamente el doctor que cubre `date` + `start_time`.
    2. Valida que `start_time` pertenezca a un slot libre válido del doctor.
    3. Calcula `startAt` y `endAt` (+20 min) en `America/Lima`.
    4. Inserta cita en transacción (si hay choque por constraint `23P01`, devuelve `409 Conflict` con los siguientes slots libres).
    5. Actualiza `patient.fullName`, `patient.nextAppointmentAt` y, si `auto_handoff === true`, cambia `patient.attentionMode = "HUMANO"`.
    6. Adjunta en la respuesta la plantilla oficial de indicaciones (`KnowledgeItem`) del doctor (`bookingTemplateKey`).
  - Respuesta `201`: `{ appointment_id, status: "CONFIRMED", doctor_name, start_iso, end_iso, attention_mode, confirmation_template: { description, media_type, media_url } }`.
- `PATCH /api/v1/patients/[waId]/handoff`
  - Body: `{ patient_name?: string, whatsapp_name?: string, reason?: string, appointment_date?: string }`
  - Lógica: Cambia `attentionMode = "HUMANO"`, guarda datos y si existe `TELEGRAM_BOT_TOKEN` + `TELEGRAM_CHAT_ID` configurados en `AppSetting` o `.env`, envía alerta a Telegram.
- `GET /api/v1/knowledge?q=...`
  - Lógica: Búsqueda normalizada por `key`, `aliases` y coincidencia por palabras.
  - Respuesta `200`: `{ found: true, key, description, media_type, media_url }` o `{ found: false, message }`.
- `GET /api/v1/followups/pending` & `PATCH /api/v1/patients/[waId]/followups`
  - Permite consultar y actualizar estados `followup1`, `followup2`, `followup3`, `reminderStatus`.

## 6. Panel Web (Protegido con Login)
Autenticación por sesión JWT en cookie `httpOnly` (`AUTH_SECRET`). Usuario admin inicial creado desde `ADMIN_EMAIL` y `ADMIN_PASSWORD` en el seed.
Vistas (sidebar limpio en español):
1. `/calendar` — **Agenda:** FullCalendar interactivo (día/semana/mes), filtro por doctor, crear cita manual, mover (drag & drop validando choques), cancelar/completar cita.
2. `/patients` — **Pacientes (CRM):** Tabla con búsqueda, filtro `IA` / `HUMANO`, switch en 1 clic para cambiar `IA ↔ HUMANO`, edición rápida de `Seguimiento 1/2/3` y `Recordatorio`, y drawer lateral con historial de citas.
3. `/schedules` — **Horarios y Feriados:** Gestión de turnos semanales por doctor + tabla/calendario para agregar feriados, días libres o turnos especiales.
4. `/knowledge` — **Plantillas y Precios:** CRUD visual de `KnowledgeItem` con vista previa de imagen y aliases.
5. `/settings` — **Integraciones:** Visualización de URLs de endpoints para n8n, botón copiar, configuración opcional de alertas Telegram (bot token + chat ID + botón "Enviar prueba").

## 7. Datos Semilla de KnowledgeItem (exactos de Vascuvital)
Cargar las plantillas oficiales:
- `info` (imagen `https://imagenes.inspiramkt.agency/vascuvital0005.jpg`)
- Costos de procedimientos (`costo escleroterapia`, `costo laser transdermico`, `costo stripping de varices reticulares`, `costo eco doppler venoso de una extremidad`, `costo eco doppler venoso de ambas extremidades`, `costo eco doppler arterial de una extremidad`, `costo eco doppler arterial de ambas extremidades`, `costo ecografia carotidea`, `costo ecografia vascular para creacion de fistula arterio venosa`, `costo informe medico cardiovascular`, `costo curacion avanzada de heridas`, `costo cirugia con laser`, `costo cirugia convencional de varices`, todos con imagen `https://imagenes.inspiramkt.agency/vascuvital0003.jpg`)
- `cita reservada dr carlos quispe` (imagen `https://imagenes.inspiramkt.agency/vascuvital0001.jpg`)
- `cita reservada dra cindy vasquez` (aliases: `["cita reservada dra cindy vazquez", "indicaciones dra cindy"]`, imagen `https://imagenes.inspiramkt.agency/vascuvital0002.jpg`)
Ubicación oficial única: `Av. Brasil Nro. 2730, Edificio Qualis, Consultorio 502 - Pueblo Libre` (`https://maps.app.goo.gl/4a1LdqKqU6otAtsS7`).