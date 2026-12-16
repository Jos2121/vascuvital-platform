// /api/admin/schedules — CRUD de turnos semanales (DoctorSchedule).
// POST crea, PATCH actualiza, DELETE borra un turno por id.
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/adminAuth";
import { isValidTimeString, timeToMinutes } from "@/lib/timezone";

export const dynamic = "force-dynamic";

const CreateBody = z
  .object({
    doctorId: z.string().min(1),
    dayOfWeek: z.number().int().min(0).max(6),
    startTime: z.string().refine(isValidTimeString, "Hora inválida (HH:mm)."),
    endTime: z.string().refine(isValidTimeString, "Hora inválida (HH:mm)."),
    shiftLabel: z.enum(["Manana", "Tarde", "Noche"]),
  })
  .refine((v) => timeToMinutes(v.endTime) > timeToMinutes(v.startTime), {
    message: "La hora de fin debe ser mayor que la de inicio.",
    path: ["endTime"],
  });

export async function GET() {
  const auth = await requireSession();
  if (auth) return auth;
  const schedules = await prisma.doctorSchedule.findMany({
    include: { doctor: true },
    orderBy: [{ doctorId: "asc" }, { dayOfWeek: "asc" }],
  });
  return NextResponse.json({ schedules });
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
  const created = await prisma.doctorSchedule.create({ data: parsed.data });
  return NextResponse.json({ ok: true, schedule: created }, { status: 201 });
}
