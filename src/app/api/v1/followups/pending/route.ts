// GET /api/v1/followups/pending. SPEC.md §5.
// Devuelve pacientes con al menos un seguimiento/recordatorio "Pendiente".

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiKey } from "@/lib/apiAuth";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const auth = requireApiKey(req);
  if (auth) return auth;

  const patients = await prisma.patient.findMany({
    where: {
      OR: [
        { followup1: "Pendiente" },
        { followup2: "Pendiente" },
        { followup3: "Pendiente" },
        { reminderStatus: "Pendiente" },
      ],
    },
    orderBy: { updatedAt: "desc" },
    select: {
      id: true,
      waId: true,
      fullName: true,
      whatsappName: true,
      followup1: true,
      followup2: true,
      followup3: true,
      reminderStatus: true,
      nextAppointmentAt: true,
      updatedAt: true,
    },
  });

  return NextResponse.json({
    pending: patients.map((p) => ({
      patient_id: p.id,
      wa_id: p.waId,
      full_name: p.fullName,
      whatsapp_name: p.whatsappName,
      followup1: p.followup1,
      followup2: p.followup2,
      followup3: p.followup3,
      reminder_status: p.reminderStatus,
      next_appointment_at: p.nextAppointmentAt,
      updated_at: p.updatedAt,
    })),
  });
}
