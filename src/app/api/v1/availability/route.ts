// GET /api/v1/availability?date=YYYY-MM-DD&doctor_id=...  SPEC.md §5.
// Calcula slots de 20 min en America/Lima cruzando DoctorSchedule,
// ScheduleException y Appointment(CONFIRMED). Omite horarios pasados si la
// fecha es hoy. Si no hay cupos → next_available_dates (próximos 3 días con cupo).

import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireApiKey } from "@/lib/apiAuth";
import { addDays, isValidDateString } from "@/lib/timezone";
import {
  getAvailability,
  mapScheduleEntry,
  mapExceptionEntry,
  mapBookedSlot,
} from "@/services/availabilityService";
import { parseDateInLima } from "@/lib/timezone";

export const dynamic = "force-dynamic";

const Query = z.object({
  date: z
    .string()
    .refine(isValidDateString, "date debe ser una fecha válida YYYY-MM-DD"),
  doctor_id: z.string().optional(),
});

export async function GET(req: Request) {
  const auth = requireApiKey(req);
  if (auth) return auth;

  const url = new URL(req.url);
  const parsed = Query.safeParse({
    date: url.searchParams.get("date"),
    doctor_id: url.searchParams.get("doctor_id") ?? undefined,
  });
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Bad Request", message: "Parámetros inválidos.", details: parsed.error.issues },
      { status: 400 },
    );
  }

  const { date: dateStr, doctor_id } = parsed.data;

  // Validar doctor si se especifica.
  if (doctor_id) {
    const doctor = await prisma.doctor.findUnique({ where: { id: doctor_id } });
    if (!doctor) {
      return NextResponse.json(
        { error: "Not Found", message: "Doctor no encontrado." },
        { status: 404 },
      );
    }
  }

  // Horizonte para calcular next_available_dates (hasta 60 días adelante).
  const fromDate = parseDateInLima(dateStr);
  const horizonEnd = addDays(fromDate, 62);

  // Doctores activos.
  let doctors = await prisma.doctor.findMany({
    where: { isActive: true },
    select: { id: true, name: true, isActive: true, slotDurationMin: true },
  });
  if (doctor_id) doctors = doctors.filter((d) => d.id === doctor_id);

  // Horarios recurrentes activos (con doctor para slotDurationMin).
  const schedules = await prisma.doctorSchedule.findMany({
    where: { isActive: true, doctor: { isActive: true } },
    include: { doctor: true },
  });
  let scheduleEntries = schedules.map(mapScheduleEntry);
  if (doctor_id) scheduleEntries = scheduleEntries.filter((s) => s.doctorId === doctor_id);

  // Excepciones: se traen todas (pocas filas) para evitar problemas de zona
  // horaria con la columna DATE y para cubrir next_available_dates.
  const exceptions = await prisma.scheduleException.findMany();
  const exceptionEntries = exceptions.map(mapExceptionEntry);

  // Citas confirmadas dentro del horizonte (TIMESTAMPTZ → comparación absoluta).
  const appts = await prisma.appointment.findMany({
    where: {
      status: "CONFIRMED",
      startAt: { gte: fromDate.toJSDate(), lt: horizonEnd.toJSDate() },
    },
  });
  const booked = appts.map(mapBookedSlot);

  const result = getAvailability({
    date: dateStr,
    schedules: scheduleEntries,
    exceptions: exceptionEntries,
    booked,
    doctors,
  });

  return NextResponse.json(result);
}
