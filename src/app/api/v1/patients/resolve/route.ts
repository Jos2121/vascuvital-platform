// POST /api/v1/patients/resolve. SPEC.md §5.
// Body: { wa_id: string, whatsapp_name?: string }
// Limpia `+` de wa_id, hace upsert. Nuevo → attentionMode IA. Existente →
// actualiza whatsappName si llegó uno no vacío.
// Respuesta 200: { patient_id, wa_id, attention_mode, full_name, is_new }

import { NextResponse } from "next/server";
import { z } from "zod";
import { Prisma, type Patient } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireApiKey } from "@/lib/apiAuth";
import { cleanWaId, isValidWaId } from "@/lib/patient";

export const dynamic = "force-dynamic";

const Body = z.object({
  wa_id: z.string().min(1, "wa_id es obligatorio"),
  whatsapp_name: z.string().optional(),
});

export async function POST(req: Request) {
  const auth = requireApiKey(req);
  if (auth) return auth;

  // Parsear body.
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
      {
        error: "Bad Request",
        message: "Body inválido.",
        details: parsed.error.issues,
      },
      { status: 400 },
    );
  }

  const waId = cleanWaId(parsed.data.wa_id);
  if (!isValidWaId(waId)) {
    return NextResponse.json(
      { error: "Bad Request", message: "wa_id inválido." },
      { status: 400 },
    );
  }

  const whatsappName = parsed.data.whatsapp_name?.trim() || null;

  // findFirst + create/update para conocer `is_new` de forma fiable.
  const existing = await prisma.patient.findUnique({ where: { waId } });

  if (existing) {
    const data = whatsappName ? { whatsappName } : {};
    const updated = await prisma.patient.update({ where: { waId }, data });
    return NextResponse.json({
      patient_id: updated.id,
      wa_id: updated.waId,
      attention_mode: updated.attentionMode,
      full_name: updated.fullName,
      is_new: false,
    });
  }

  let created: Patient;
  let isNew = true;
  try {
    created = await prisma.patient.create({
      data: { waId, whatsappName, attentionMode: "IA" },
    });
  } catch (e) {
    // Carrera: dos mensajes simultáneos del mismo wa_id. El segundo create
    // falla por la unique constraint; devolvemos el registro ya existente.
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      const existingRace = await prisma.patient.findUnique({ where: { waId } });
      if (!existingRace) throw e;
      created = existingRace;
      isNew = false;
    } else {
      throw e;
    }
  }
  return NextResponse.json({
    patient_id: created.id,
    wa_id: created.waId,
    attention_mode: created.attentionMode,
    full_name: created.fullName,
    is_new: isNew,
  });
}
