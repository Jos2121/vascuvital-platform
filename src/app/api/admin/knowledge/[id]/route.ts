// PATCH/DELETE /api/admin/knowledge/[id]
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/adminAuth";

export const dynamic = "force-dynamic";

const PatchBody = z.object({
  key: z.string().min(1).optional(),
  aliases: z.array(z.string()).optional(),
  title: z.string().min(1).optional(),
  description: z.string().min(1).optional(),
  mediaType: z.enum(["image", "video", "audio"]).nullable().optional(),
  mediaUrl: z.string().nullable().optional(),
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
  const existing = await prisma.knowledgeItem.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Not Found", message: "Item no encontrado." }, { status: 404 });
  }
  const data: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(parsed.data)) {
    if (v !== undefined) data[k] = v;
  }
  const updated = await prisma.knowledgeItem.update({ where: { id }, data });
  return NextResponse.json({ ok: true, item: updated });
}

export async function DELETE(
  _req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const auth = await requireSession();
  if (auth) return auth;
  const { id } = await ctx.params;
  const existing = await prisma.knowledgeItem.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Not Found", message: "Item no encontrado." }, { status: 404 });
  }
  await prisma.knowledgeItem.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
