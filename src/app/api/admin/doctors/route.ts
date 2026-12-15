// GET /api/admin/doctors — Lista doctores (con horarios).
// POST /api/admin/doctors — Crea un doctor nuevo.
import { NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/adminAuth";

export const dynamic = "force-dynamic";

const CreateBody = z.object({
  name: z.string().trim().min(2, "El nombre es obligatorio."),
  slug: z.string().trim().min(2).optional(),
  specialty: z.string().trim().nullable().optional(),
  cmp: z.string().trim().nullable().optional(),
  rne: z.string().trim().nullable().optional(),
  slotDurationMin: z.number().int().min(5).max(120).optional(),
  bookingTemplateKey: z.string().trim().nullable().optional(),
  colorHex: z.string().regex(/^#[0-9a-fA-F]{6}$/).nullable().optional(),
});

/** Genera un slug tipo "dr-carlos-quispe" a partir del nombre. */
function slugify(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-");
}

export async function GET() {
  const auth = await requireSession();
  if (auth) return auth;

  const doctors = await prisma.doctor.findMany({
    include: { schedules: { orderBy: { dayOfWeek: "asc" } } },
    orderBy: { name: "asc" },
  });
  return NextResponse.json({ doctors });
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

  const { name, specialty, cmp, rne, slotDurationMin, bookingTemplateKey, colorHex } = parsed.data;

  // Generar slug único: usa el provisto o lo deriva del nombre. Si existe, añade sufijo -2, -3, ...
  let slug = parsed.data.slug ?? slugify(name);
  let suffix = 2;
  while (await prisma.doctor.findUnique({ where: { slug } })) {
    slug = `${parsed.data.slug ?? slugify(name)}-${suffix++}`;
  }

  try {
    const created = await prisma.doctor.create({
      data: {
        slug,
        name,
        specialty: specialty || null,
        cmp: cmp || null,
        rne: rne || null,
        slotDurationMin: slotDurationMin ?? 20,
        bookingTemplateKey: bookingTemplateKey || null,
        colorHex: colorHex || null,
        isActive: true,
      },
      include: { schedules: { orderBy: { dayOfWeek: "asc" } } },
    });
    return NextResponse.json({ ok: true, doctor: created }, { status: 201 });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return NextResponse.json(
        { error: "Conflict", message: "Ya existe un doctor con ese slug." },
        { status: 409 },
      );
    }
    console.error("[admin/doctors] create error:", e);
    return NextResponse.json({ error: "Internal Server Error", message: "No se pudo crear el doctor." }, { status: 500 });
  }
}
