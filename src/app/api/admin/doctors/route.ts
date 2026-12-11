// GET /api/admin/doctors — Lista doctores (con horarios).
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/adminAuth";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireSession();
  if (auth) return auth;

  const doctors = await prisma.doctor.findMany({
    include: { schedules: { orderBy: { dayOfWeek: "asc" } } },
    orderBy: { name: "asc" },
  });
  return NextResponse.json({ doctors });
}
