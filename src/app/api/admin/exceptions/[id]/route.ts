// DELETE /api/admin/exceptions/[id]
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/adminAuth";

export const dynamic = "force-dynamic";

export async function DELETE(
  _req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const auth = await requireSession();
  if (auth) return auth;
  const { id } = await ctx.params;
  const existing = await prisma.scheduleException.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Not Found", message: "Excepción no encontrada." }, { status: 404 });
  }
  await prisma.scheduleException.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
