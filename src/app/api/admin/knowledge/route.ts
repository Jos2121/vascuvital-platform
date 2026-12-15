// /api/admin/knowledge — CRUD de KnowledgeItem.
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/adminAuth";

export const dynamic = "force-dynamic";

const Body = z.object({
  key: z.string().min(1),
  aliases: z.array(z.string()).default([]),
  title: z.string().min(1),
  description: z.string().min(1),
  mediaType: z.enum(["image", "video", "audio"]).nullable().optional(),
  mediaUrl: z.string().nullable().optional(),
  isActive: z.boolean().optional(),
});

export async function GET(req: Request) {
  const auth = await requireSession();
  if (auth) return auth;
  const url = new URL(req.url);
  const PAGE_SIZE = 8;
  const page = Math.max(1, Number(url.searchParams.get("page") ?? "1"));
  const skip = (page - 1) * PAGE_SIZE;

  const [items, total] = await Promise.all([
    prisma.knowledgeItem.findMany({
      orderBy: { key: "asc" },
      skip,
      take: PAGE_SIZE,
    }),
    prisma.knowledgeItem.count(),
  ]);
  return NextResponse.json({ items, total, page, pageSize: PAGE_SIZE });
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
  const parsed = Body.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Bad Request", message: "Body inválido.", details: parsed.error.issues },
      { status: 400 },
    );
  }
  try {
    const created = await prisma.knowledgeItem.create({ data: parsed.data });
    return NextResponse.json({ ok: true, item: created }, { status: 201 });
  } catch {
    // key duplicada
    return NextResponse.json(
      { error: "Conflict", message: "Ya existe un item con esa key." },
      { status: 409 },
    );
  }
}
