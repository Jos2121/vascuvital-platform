// PATCH /api/v1/patients/[waId]/followups. SPEC.md §5.
// Body: { followup1?, followup2?, followup3?, reminder_status? }
// Actualiza los estados de seguimiento del paciente.

import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireApiKey } from "@/lib/apiAuth";
import { cleanWaId } from "@/lib/patient";

export const dynamic = "force-dynamic";

const Body = z
  .object({
    followup1: z.string().optional(),
    followup2: z.string().optional(),
    followup3: z.string().optional(),
    // Aceptamos ambas formas (snake y camel) por compatibilidad.
    reminder_status: z.string().optional(),
    reminderStatus: z.string().optional(),
  })
  .refine(
    (v) =>
      v.followup1 !== undefined ||
      v.followup2 !== undefined ||
      v.followup3 !== undefined ||
      v.reminder_status !== undefined ||
      v.reminderStatus !== undefined,
    { message: "Debe enviar al menos un campo para actualizar." },
  );

export async function PATCH(
  req: Request,
  ctx: { params: Promise<{ waId: string }> },
) {
  const auth = requireApiKey(req);
  if (auth) return auth;

  const { waId: rawWaId } = await ctx.params;
  const waId = cleanWaId(rawWaId);
  if (!waId) {
    return NextResponse.json(
      { error: "Bad Request", message: "waId inválido." },
      { status: 400 },
    );
  }

  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return NextResponse.json(
      { error: "Bad Request", message: "Body JSON inválido." },
      { status: 400 },
    );
  }

  const parsed = Body.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Bad Request", message: "Body inválido.", details: parsed.error.issues },
      { status: 400 },
    );
  }

  const patient = await prisma.patient.findUnique({ where: { waId } });
  if (!patient) {
    return NextResponse.json(
      { error: "Not Found", message: "Paciente no encontrado." },
      { status: 404 },
    );
  }

  const data: Record<string, string> = {};
  if (parsed.data.followup1 !== undefined) data.followup1 = parsed.data.followup1;
  if (parsed.data.followup2 !== undefined) data.followup2 = parsed.data.followup2;
  if (parsed.data.followup3 !== undefined) data.followup3 = parsed.data.followup3;
  const reminder = parsed.data.reminder_status ?? parsed.data.reminderStatus;
  if (reminder !== undefined) data.reminderStatus = reminder;

  const updated = await prisma.patient.update({ where: { id: patient.id }, data });

  return NextResponse.json({
    ok: true,
    patient_id: updated.id,
    wa_id: updated.waId,
    followup1: updated.followup1,
    followup2: updated.followup2,
    followup3: updated.followup3,
    reminder_status: updated.reminderStatus,
  });
}
