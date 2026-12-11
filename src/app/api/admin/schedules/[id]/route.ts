// PATCH/DELETE /api/admin/schedules/[id]
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/adminAuth";

export const dynamic = "force-dynamic";

const PatchBody = z.object({
  dayOfWeek: z.number().int().min(0).max(6).optional(),
  startTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  endTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  shiftLabel: z.enum(["Manana", "Tarde", "Noche"]).optional(),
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
  const parsed = PatchBody.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Bad Request", message: "Body inválido.", details: parsed.error.issues },
      { status: 400 },
    );
  }
  const existing = await prisma.doctorSchedule.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Not Found", message: "Turno no encontrado." }, { status: 404 });
  }
  const data: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(parsed.data)) {
    if (v !== undefined) data[k] = v;
  }
  const updated = await prisma.doctorSchedule.update({ where: { id }, data });
  return NextResponse.json({ ok: true, schedule: updated });
}

export async function DELETE(
  _req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const auth = await requireSession();
  if (auth) return auth;
  const { id } = await ctx.params;
  const existing = await prisma.doctorSchedule.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Not Found", message: "Turno no encontrado." }, { status: 404 });
  }
  await prisma.doctorSchedule.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
