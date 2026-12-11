// PATCH /api/v1/patients/[waId]/handoff. SPEC.md §5.
// Body: { patient_name?, whatsapp_name?, reason?, appointment_date? }
// Cambia attentionMode = "HUMANO", guarda datos y, si hay Telegram
// configurado (AppSetting o .env), envía alerta (sin romper el flujo).

import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireApiKey } from "@/lib/apiAuth";
import { cleanWaId } from "@/lib/patient";
import { sendTelegramAlert } from "@/lib/telegram";

export const dynamic = "force-dynamic";

const Body = z.object({
  patient_name: z.string().optional(),
  whatsapp_name: z.string().optional(),
  reason: z.string().optional(),
  appointment_date: z.string().optional(),
});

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
    // Body opcional/vacío: permitido (solo cambia a HUMANO).
    json = {};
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

  const data: Record<string, unknown> = { attentionMode: "HUMANO" as const };
  if (parsed.data.patient_name && parsed.data.patient_name.trim()) {
    data.fullName = parsed.data.patient_name.trim();
  }
  if (parsed.data.whatsapp_name && parsed.data.whatsapp_name.trim()) {
    data.whatsappName = parsed.data.whatsapp_name.trim();
  }

  const updated = await prisma.patient.update({ where: { id: patient.id }, data });

  // Alerta a Telegram (no bloqueante).
  const lines = [
    "🤚 Handoff a humano — Vascuvital",
    `Paciente: ${updated.fullName ?? updated.whatsappName ?? waId}`,
    `WhatsApp: ${waId}`,
  ];
  if (parsed.data.reason) lines.push(`Motivo: ${parsed.data.reason}`);
  if (parsed.data.appointment_date) lines.push(`Cita: ${parsed.data.appointment_date}`);
  await sendTelegramAlert(prisma, lines.join("\n"));

  return NextResponse.json({
    ok: true,
    patient_id: updated.id,
    wa_id: updated.waId,
    attention_mode: updated.attentionMode,
  });
}
