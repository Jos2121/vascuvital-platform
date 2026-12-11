// PATCH /api/admin/appointments/[id] — Mover (drag&drop) o cambiar estado.
// DELETE /api/admin/appointments/[id] — Cancelar cita.
import { NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/adminAuth";
import { parseDateInLima, combineDateAndTime } from "@/lib/timezone";

export const dynamic = "force-dynamic";

const PatchBody = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  startTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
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
  if (parsed.data.status !== undefined) data.status = parsed.data.status;
  if (parsed.data.notes !== undefined) data.notes = parsed.data.notes;

  // Mover (drag&drop): nueva fecha/hora.
  if (parsed.data.date && parsed.data.startTime) {
    const startDt = combineDateAndTime(parseDateInLima(parsed.data.date), parsed.data.startTime);
    const endDt = startDt.plus({ minutes: existing.doctor.slotDurationMin });
    data.startAt = startDt.toUTC().toJSDate();
    data.endAt = endDt.toUTC().toJSDate();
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

  // Cancelar (soft delete): marcar CANCELLED en vez de borrar físicamente.
  const updated = await prisma.appointment.update({
    where: { id },
    data: { status: "CANCELLED" },
  });
  return NextResponse.json({ ok: true, appointment: updated });
}
