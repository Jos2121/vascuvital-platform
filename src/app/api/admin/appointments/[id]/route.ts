// PATCH /api/admin/appointments/[id] — Mover (drag&drop) o cambiar estado.
// DELETE /api/admin/appointments/[id] — Cancelar cita.
import { NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/adminAuth";
import { parseDateInLima, combineDateAndTime, isValidDateString, isValidTimeString } from "@/lib/timezone";

export const dynamic = "force-dynamic";

const PatchBody = z.object({
  patientId: z.string().min(1).optional(),
  doctorId: z.string().min(1).optional(),
  date: z.string().refine(isValidDateString, "Fecha inválida (YYYY-MM-DD).").optional(),
  startTime: z.string().refine(isValidTimeString, "Hora inválida (HH:mm).").optional(),
  status: z.enum(["CONFIRMED", "CANCELLED", "COMPLETED", "NO_SHOW"]).optional(),
  notes: z.string().nullable().optional(),
});

function isOverlapError(e: unknown): boolean {
  if (e instanceof Prisma.PrismaClientKnownRequestError) {
    if (e.code === "P2002") return true;
    const meta = e.meta as Record<string, unknown> | undefined;
    if (meta && (meta.code === "23P01" || meta.constraint === "appointments_no_overlap_confirmed")) return true;
  }
  return /exclusion_violation|23P01|no_overlap_confirmed/i.test((e as Error)?.message ?? "");
}

export async function PATCH(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const auth = await requireSession();
  if (auth) return auth;

  const { id } = await ctx.params;
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return NextResponse.json({ error: "Bad Request", message: "Body inválido." }, { status: 400 });
  }
  const parsed = PatchBody.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Bad Request", message: "Body inválido.", details: parsed.error.issues },
      { status: 400 },
    );
  }

  const existing = await prisma.appointment.findUnique({ where: { id }, include: { doctor: true } });
  if (!existing) {
    return NextResponse.json({ error: "Not Found", message: "Cita no encontrada." }, { status: 404 });
  }

  const data: Record<string, unknown> = {};
  if (parsed.data.patientId !== undefined) data.patientId = parsed.data.patientId;
  if (parsed.data.notes !== undefined) data.notes = parsed.data.notes?.trim() ? parsed.data.notes.trim() : null;
  if (parsed.data.status !== undefined) data.status = parsed.data.status;

  // Si se cambia el doctor, validar que exista y usar su slotDurationMin para recalcular endAt.
  let doctor = existing.doctor;
  if (parsed.data.doctorId !== undefined) {
    const newDoctor = await prisma.doctor.findUnique({ where: { id: parsed.data.doctorId } });
    if (!newDoctor) {
      return NextResponse.json({ error: "Not Found", message: "Doctor no encontrado." }, { status: 404 });
    }
    data.doctorId = parsed.data.doctorId;
    doctor = newDoctor;
  }

  // Mover (drag&drop o edición): nueva fecha/hora.
  // Recalcular endAt si cambió la fecha/hora o el doctor (slotDurationMin distinto).
  const newDate = parsed.data.date;
  const newTime = parsed.data.startTime;
  if (newDate && newTime) {
    const startDt = combineDateAndTime(parseDateInLima(newDate), newTime);
    const endDt = startDt.plus({ minutes: doctor.slotDurationMin });
    data.startAt = startDt.toUTC().toJSDate();
    data.endAt = endDt.toUTC().toJSDate();
  } else if (parsed.data.doctorId !== undefined) {
    // Solo cambió el doctor: mantener fecha/hora pero recalcular duración.
    const startDt = existing.startAt;
    const endDt = new Date(startDt.getTime() + doctor.slotDurationMin * 60_000);
    data.endAt = endDt;
  }

  try {
    const updated = await prisma.appointment.update({
      where: { id },
      data,
      include: { doctor: true, patient: true },
    });
    return NextResponse.json({ ok: true, appointment: updated });
  } catch (e) {
    if (isOverlapError(e)) {
      return NextResponse.json(
        { error: "Conflict", message: "La nueva hora choca con otra cita existente." },
        { status: 409 },
      );
    }
    console.error("[admin/appointments] patch error:", e);
    return NextResponse.json({ error: "Internal Server Error", message: "No se pudo actualizar la cita." }, { status: 500 });
  }
}

export async function DELETE(
  _req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const auth = await requireSession();
  if (auth) return auth;

  const { id } = await ctx.params;
  const existing = await prisma.appointment.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Not Found", message: "Cita no encontrada." }, { status: 404 });
  }

  // Eliminación física: borra la cita de la base de datos.
  await prisma.appointment.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
