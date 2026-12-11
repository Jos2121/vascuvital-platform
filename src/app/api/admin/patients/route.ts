// GET /api/admin/patients — Lista pacientes con búsqueda y filtro.
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/adminAuth";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const auth = await requireSession();
  if (auth) return auth;

  const url = new URL(req.url);
  const q = url.searchParams.get("q")?.trim() ?? "";
  const mode = url.searchParams.get("mode"); // IA | HUMANO | null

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
    take: 500,
  });

  return NextResponse.json({ patients });
}
