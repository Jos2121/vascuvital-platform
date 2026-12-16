// PATCH /api/admin/doctors/[id] — Actualiza doctor (color, plantilla, activo).
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/adminAuth";

export const dynamic = "force-dynamic";

const Body = z.object({
  name: z.string().optional(),
  specialty: z.string().nullable().optional(),
  cmp: z.string().nullable().optional(),
  rne: z.string().nullable().optional(),
  slotDurationMin: z.number().int().min(5).max(120).optional(),
  bookingTemplateKey: z.string().nullable().optional(),
  colorHex: z.string().regex(/^#[0-9a-fA-F]{6}$/).nullable().optional(),
  isActive: z.boolean().optional(),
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

  const existing = await prisma.doctor.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Not Found", message: "Doctor no encontrado." }, { status: 404 });
  }

  const data: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(parsed.data)) {
    if (v !== undefined) data[k] = v;
  }
  const updated = await prisma.doctor.update({ where: { id }, data });
  return NextResponse.json({ ok: true, doctor: updated });
}
