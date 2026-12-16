// GET /api/admin/patients — Lista pacientes con búsqueda y filtro.
// POST /api/admin/patients — Crea un paciente de forma manual.
import { NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/adminAuth";
import { cleanWaId, isValidWaId } from "@/lib/patient";
import { parsePage } from "@/lib/utils";

export const dynamic = "force-dynamic";

const CreateBody = z.object({
  waId: z.string().min(1, "El número de WhatsApp es obligatorio."),
  fullName: z.string().trim().nullable().optional(),
  whatsappName: z.string().trim().nullable().optional(),
  attentionMode: z.enum(["IA", "HUMANO"]).optional(),
  notes: z.string().trim().nullable().optional(),
});

export async function GET(req: Request) {
  const auth = await requireSession();
  if (auth) return auth;

  const url = new URL(req.url);
  const q = url.searchParams.get("q")?.trim() ?? "";
  const mode = url.searchParams.get("mode"); // IA | HUMANO | null
  const PAGE_SIZE = 10;
  const page = parsePage(url.searchParams.get("page"));
  const skip = (page - 1) * PAGE_SIZE;

  const where: Record<string, unknown> = {};
  if (q) {
    where.OR = [
      { fullName: { contains: q, mode: "insensitive" } },
      { whatsappName: { contains: q, mode: "insensitive" } },
      { waId: { contains: q } },
    ];
  }
  if (mode === "IA" || mode === "HUMANO") {
    where.attentionMode = mode;
  }

  const patients = await prisma.patient.findMany({
    where,
    orderBy: { updatedAt: "desc" },
    skip,
    take: PAGE_SIZE,
  });

  const total = await prisma.patient.count({ where });

  return NextResponse.json({ patients, total, page, pageSize: PAGE_SIZE });
}

// POST /api/admin/patients — Crea un paciente de forma manual desde el panel.
// Limpia el waId (solo dígitos, sin "+"). Devuelve 409 si ya existe.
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

  const waId = cleanWaId(parsed.data.waId);
  if (!isValidWaId(waId)) {
    return NextResponse.json(
      { error: "Bad Request", message: "El número de WhatsApp no es válido (mínimo 6 dígitos)." },
      { status: 400 },
    );
  }

  try {
    const created = await prisma.patient.create({
      data: {
        waId,
        fullName: parsed.data.fullName || null,
        whatsappName: parsed.data.whatsappName || null,
        attentionMode: parsed.data.attentionMode ?? "IA",
        notes: parsed.data.notes || null,
      },
    });
    return NextResponse.json({ ok: true, patient: created }, { status: 201 });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return NextResponse.json(
        { error: "Conflict", message: "Ya existe un paciente con ese número de WhatsApp." },
        { status: 409 },
      );
    }
    console.error("[admin/patients] create error:", e);
    return NextResponse.json({ error: "Internal Server Error", message: "No se pudo crear el paciente." }, { status: 500 });
  }
}
