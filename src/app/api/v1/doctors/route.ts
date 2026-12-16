// GET /api/v1/doctors — Consulta de turnos semanales por doctor (SPEC.md §5).
// Autenticación: header `X-API-Key` (misma clave que el resto de /api/v1/*).
//
// Parámetros (todos opcionales):
//   doctor=<nombre o parte del nombre>  → filtra por doctor (tolerante a tildes
//                                         y a vasquez/vazquez). Sin este valor
//                                         devuelve todos los doctores activos.
//
// Respuesta 200 (2xx siempre que la consulta sea válida):
// {
//   "found": true,
//   "date": "2026-12-15",
//   "doctors": [
//     {
//       "doctor_id": "...",
//       "doctor_name": "Dra. Cindy Vásquez Marzano",
//       "working_days": ["Viernes"],
//       "shifts": [
//         { "day_of_week": 5, "day_name": "Viernes",
//           "start_time": "16:00", "end_time": "19:00", "shift_label": "Tarde" }
//       ]
//     }
//   ],
//   "summary": ["Dra. Cindy Vásquez Marzano: Viernes 16:00-19:00 (Tarde)."],
//   "available_doctors": [{ "doctor_id": "...", "doctor_name": "..." }]
// }
// Si `doctor` no coincide con nadie: 200 con `found: false` + `available_doctors`,
// para que el agente pueda sugerir los nombres correctos sin romperse.

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiKey } from "@/lib/apiAuth";
import { buildDoctorScheduleResponse } from "@/services/doctorScheduleService";
import { formatDate, nowInLima } from "@/lib/timezone";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const auth = requireApiKey(req);
  if (auth) return auth;

  const url = new URL(req.url);
  const doctor = url.searchParams.get("doctor")?.trim() || undefined;

  let doctors;
  try {
    doctors = await prisma.doctor.findMany({
      where: { isActive: true },
      select: {
        id: true,
        name: true,
        slug: true,
        specialty: true,
        cmp: true,
        rne: true,
        slotDurationMin: true,
        isActive: true,
        schedules: {
          select: {
            doctorId: true,
            dayOfWeek: true,
            startTime: true,
            endTime: true,
            shiftLabel: true,
            isActive: true,
          },
        },
      },
      orderBy: { name: "asc" },
    });
  } catch (e) {
    console.error("[v1/doctors] error de consulta:", e);
    return NextResponse.json(
      { error: "Internal Server Error", message: "No se pudieron consultar los doctores." },
      { status: 500 },
    );
  }

  const result = buildDoctorScheduleResponse(doctors, { doctor });

  // Reordenar campos para que el agente vea primero el resultado y, al final,
  // la fecha de la consulta.
  const { found, message, doctors: matched, summary, available_doctors } = result;
  return NextResponse.json({
    found,
    ...(message ? { message } : {}),
    date: formatDate(nowInLima()),
    doctors: matched,
    summary,
    available_doctors,
  });
}
