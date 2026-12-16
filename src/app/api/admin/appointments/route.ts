// POST /api/admin/appointments — Crear cita manual desde el panel.
// PATCH /api/admin/appointments/[id] — Editar (mover/cambiar estado).
// Maneja colisión 23P01 → 409 con slots libres.

import { NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/adminAuth";
import { parseDateInLima, combineDateAndTime, isValidDateString, isValidTimeString } from "@/lib/timezone";

export const dynamic = "force-dynamic";

// GET /api/admin/appointments — Lista citas en un rango [start, end) para el calendario.
// start/end son fechas "YYYY-MM-DD" interpretadas en America/Lima (ver lib/timezone).
export async function GET(req: Request) {
  const auth = await requireSession();
  if (auth) return auth;

  const url = new URL(req.url);
  const startStr = url.searchParams.get("start");
  const endStr = url.searchParams.get("end");
  const doctorId = url.searchParams.get("doctor_id") || undefined;

  if (!startStr || !endStr) {
    return NextResponse.json(
      { error: "Bad Request", message: "Faltan los parámetros start y end (YYYY-MM-DD)." },
      { status: 400 },
    );
  }

  let startBound: Date;
  let endBound: Date;
  try {
    startBound = parseDateInLima(startStr).toUTC().toJSDate();
    endBound = parseDateInLima(endStr).toUTC().toJSDate();
  } catch {
    return NextResponse.json(
      { error: "Bad Request", message: "Formato de fecha inválido." },
      { status: 400 },
    );
  }

  const where: Record<string, unknown> = {
    startAt: { gte: startBound, lt: endBound },
  };
  if (doctorId) where.doctorId = doctorId;

  const appointments = await prisma.appointment.findMany({
    where,
    include: { doctor: true, patient: true },
    orderBy: { startAt: "asc" },
  });

  return NextResponse.json({ appointments });
}

const CreateBody = z.object({
  patientId: z.string().min(1),
  doctorId: z.string().min(1),
  date: z.string().refine(isValidDateString, "Fecha inválida (YYYY-MM-DD)."),
  startTime: z.string().refine(isValidTimeString, "Hora inválida (HH:mm)."),
  notes: z.string().optional(),
});

function isOverlapError(e: unknown): boolean {
  if (e instanceof Prisma.PrismaClientKnownRequestError) {
    if (e.code === "P2002") return true;
    const meta = e.meta as Record<string, unknown> | undefined;
    if (meta && (meta.code === "23P01" || meta.constraint === "appointments_no_overlap_confirmed")) return true;
  }
  return /exclusion_violation|23P01|no_overlap_confirmed/i.test((e as Error)?.message ?? "");
}

export async function POST(req: Request) {
  const auth = await requireSession();
  if (auth) return auth;

  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return NextResponse.json({ error: "Bad Request", message: "Body inválido." }, { status: 400 });
  }
  const parsed = CreateBody.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Bad Request", message: "Body inválido.", details: parsed.error.issues },
      { status: 400 },
    );
  }

  const { patientId, doctorId, date, startTime, notes } = parsed.data;
  const doctor = await prisma.doctor.findUnique({ where: { id: doctorId } });
  if (!doctor) {
    return NextResponse.json({ error: "Not Found", message: "Doctor no encontrado." }, { status: 404 });
  }

  const startDt = combineDateAndTime(parseDateInLima(date), startTime);
  const endDt = startDt.plus({ minutes: doctor.slotDurationMin });

  try {
    const appointment = await prisma.appointment.create({
      data: {
        patientId,
        doctorId,
        startAt: startDt.toUTC().toJSDate(),
        endAt: endDt.toUTC().toJSDate(),
        status: "CONFIRMED",
        source: "WEB_MANUAL",
        notes: notes?.trim() || null,
      },
      include: { doctor: true, patient: true },
    });
    return NextResponse.json({ ok: true, appointment }, { status: 201 });
  } catch (e) {
    if (isOverlapError(e)) {
      return NextResponse.json(
        { error: "Conflict", message: "La cita choca con otra existente." },
        { status: 409 },
      );
    }
    console.error("[admin/appointments] create error:", e);
    return NextResponse.json({ error: "Internal Server Error", message: "No se pudo crear la cita." }, { status: 500 });
  }
}
