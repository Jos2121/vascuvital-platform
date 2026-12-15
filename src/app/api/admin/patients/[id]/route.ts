// PATCH /api/admin/patients/[id] — Actualiza paciente (waId, modo atención, seguimientos, etc.)
// DELETE /api/admin/patients/[id] — Elimina un paciente solo si no tiene citas asociadas.
import { NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/adminAuth";
import { cleanWaId, isValidWaId } from "@/lib/patient";

export const dynamic = "force-dynamic";

const Body = z.object({
  waId: z.string().min(1).optional(),
  fullName: z.string().nullable().optional(),
  whatsappName: z.string().nullable().optional(),
  attentionMode: z.enum(["IA", "HUMANO"]).optional(),
  followup1: z.string().optional(),
  followup2: z.string().optional(),
  followup3: z.string().optional(),
  reminderStatus: z.string().optional(),
  notes: z.string().nullable().optional(),
});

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
  const parsed = Body.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Bad Request", message: "Body inválido.", details: parsed.error.issues },
      { status: 400 },
    );
  }

  const patient = await prisma.patient.findUnique({ where: { id } });
  if (!patient) {
    return NextResponse.json({ error: "Not Found", message: "Paciente no encontrado." }, { status: 404 });
  }

  // Validar waId si viene en el body (limpia dígitos y verifica longitud mínima).
  if (parsed.data.waId !== undefined) {
    const cleaned = cleanWaId(parsed.data.waId);
    if (!isValidWaId(cleaned)) {
      return NextResponse.json(
        { error: "Bad Request", message: "El número de WhatsApp no es válido (mínimo 6 dígitos)." },
        { status: 400 },
      );
    }
    // Evitar "editarlo a sí mismo" (mismo valor limpio) saltando la verificación de unicidad.
    if (cleaned !== patient.waId) {
      const exists = await prisma.patient.findUnique({ where: { waId: cleaned } });
      if (exists) {
        return NextResponse.json(
          { error: "Conflict", message: "Ya existe un paciente con ese número de WhatsApp." },
          { status: 409 },
        );
      }
    }
    parsed.data.waId = cleaned;
  }

  const data: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(parsed.data)) {
    if (v !== undefined) data[k] = v;
  }
  try {
    const updated = await prisma.patient.update({ where: { id }, data });
    return NextResponse.json({ ok: true, patient: updated });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return NextResponse.json(
        { error: "Conflict", message: "Ya existe un paciente con ese número de WhatsApp." },
        { status: 409 },
      );
    }
    throw e;
  }
}

export async function DELETE(
  _req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const auth = await requireSession();
  if (auth) return auth;

  const { id } = await ctx.params;
  const existing = await prisma.patient.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Not Found", message: "Paciente no encontrado." }, { status: 404 });
  }

  // Bloquear eliminación si tiene citas asociadas (preserva el historial clínico).
  const appointmentCount = await prisma.appointment.count({ where: { patientId: id } });
  if (appointmentCount > 0) {
    return NextResponse.json(
      {
        error: "Conflict",
        message: `No se puede eliminar: el paciente tiene ${appointmentCount} cita(s) asociada(s). Elimina o reasigna las citas primero.`,
        appointmentCount,
      },
      { status: 409 },
    );
  }

  await prisma.patient.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
