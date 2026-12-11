// GET /api/admin/patients/[id]/appointments — Historial de citas de un paciente.
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/adminAuth";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const auth = await requireSession();
  if (auth) return auth;

  const { id } = await ctx.params;
  const patient = await prisma.patient.findUnique({ where: { id } });
  if (!patient) {
    return NextResponse.json({ error: "Not Found", message: "Paciente no encontrado." }, { status: 404 });
  }

  const appointments = await prisma.appointment.findMany({
    where: { patientId: id },
    include: { doctor: true },
    orderBy: { startAt: "desc" },
  });

  return NextResponse.json({ appointments });
}
