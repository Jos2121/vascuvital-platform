// POST /api/v1/appointments. SPEC.md §5.
// Body: { wa_id, patient_name, date, start_time, doctor_id?, auto_handoff?, notes? }
// 1. Si no llega doctor_id, infiere el doctor que cubre date + start_time.
// 2. Valida que start_time pertenezca a un slot libre válido del doctor.
// 3. Calcula startAt y endAt (+duración) en America/Lima.
// 4. Inserta en transacción; si choque por constraint (23P01) → 409 + slots libres.
// 5. Actualiza patient.fullName, patient.nextAppointmentAt y, si auto_handoff,
//    patient.attentionMode = "HUMANO".
// 6. Adjunta la plantilla oficial (KnowledgeItem) del doctor (bookingTemplateKey).

import { NextResponse } from "next/server";
import { z } from "zod";
import { Prisma, type Doctor, type KnowledgeItem } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireApiKey } from "@/lib/apiAuth";
import { cleanWaId, isValidWaId } from "@/lib/patient";
import {
  getAvailability,
  mapScheduleEntry,
  mapExceptionEntry,
  mapBookedSlot,
  type ShiftResult,
} from "@/services/availabilityService";
import { parseDateInLima, combineDateAndTime } from "@/lib/timezone";

export const dynamic = "force-dynamic";

const Body = z.object({
  wa_id: z.string().min(1),
  patient_name: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "date debe ser YYYY-MM-DD"),
  start_time: z.string().regex(/^\d{2}:\d{2}$/, "start_time debe ser HH:mm"),
  doctor_id: z.string().min(1).optional(),
  auto_handoff: z.boolean().optional(),
  whatsapp_name: z.string().optional(),
  notes: z.string().optional(),
});

/** ¿Es un error de colisión del constraint EXCLUDE (PostgreSQL 23P01)? */
function isOverlapError(e: unknown): boolean {
  if (e instanceof Prisma.PrismaClientKnownRequestError) {
    // P2002 = unique constraint (algunas versiones lo usan para EXCLUDE).
    if (e.code === "P2002") return true;
    const meta = e.meta as Record<string, unknown> | undefined;
    if (meta && (meta.code === "23P01" || meta.constraint === "appointments_no_overlap_confirmed")) {
      return true;
    }
  }
  const msg = (e as Error)?.message ?? "";
  return /exclusion_violation|23P01|no_overlap_confirmed/i.test(msg);
}

/** Recopila los datos necesarios y calcula la disponibilidad para una fecha. */
async function computeAvailabilityForDate(dateStr: string, doctorId: string | null) {
  const fromDate = parseDateInLima(dateStr);
  const nextDay = combineDateAndTime(fromDate, "00:00").plus({ days: 1 });

  let doctors = await prisma.doctor.findMany({
    where: { isActive: true },
    select: { id: true, name: true, isActive: true },
  });
  if (doctorId) doctors = doctors.filter((d) => d.id === doctorId);

  const schedules = await prisma.doctorSchedule.findMany({
    where: { isActive: true, doctor: { isActive: true } },
    include: { doctor: true },
  });
  let scheduleEntries = schedules.map(mapScheduleEntry);
  if (doctorId) scheduleEntries = scheduleEntries.filter((s) => s.doctorId === doctorId);

  const exceptions = await prisma.scheduleException.findMany();
  const exceptionEntries = exceptions.map(mapExceptionEntry);

  const appts = await prisma.appointment.findMany({
    where: {
      status: "CONFIRMED",
      startAt: { gte: fromDate.toJSDate(), lt: nextDay.toJSDate() },
    },
  });
  const booked = appts.map(mapBookedSlot);

  return getAvailability({
    date: dateStr,
    schedules: scheduleEntries,
    exceptions: exceptionEntries,
    booked,
    doctors,
  });
}

/** Slots libres (plano) de un doctor a partir de los turnos. */
function freeSlotsForDoctor(shifts: ShiftResult[], doctorId: string): string[] {
  return shifts.filter((s) => s.doctor_id === doctorId).flatMap((s) => s.slots);
}

export async function POST(req: Request) {
  const auth = requireApiKey(req);
  if (auth) return auth;

  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return NextResponse.json(
      { error: "Bad Request", message: "Body JSON inválido." },
      { status: 400 },
    );
  }

  const parsed = Body.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Bad Request", message: "Body inválido.", details: parsed.error.issues },
      { status: 400 },
    );
  }

  const {
    wa_id: rawWaId,
    patient_name: patientName,
    date: dateStr,
    start_time: startTime,
    doctor_id: requestedDoctorId,
    auto_handoff: autoHandoff = false,
    whatsapp_name: whatsappName,
    notes,
  } = parsed.data;

  const waId = cleanWaId(rawWaId);
  if (!isValidWaId(waId)) {
    return NextResponse.json(
      { error: "Bad Request", message: "wa_id inválido." },
      { status: 400 },
    );
  }

  // Validar doctor si se especifica.
  let doctor: Doctor | null = null;
  if (requestedDoctorId) {
    doctor = await prisma.doctor.findUnique({ where: { id: requestedDoctorId } });
    if (!doctor || !doctor.isActive) {
      return NextResponse.json(
        { error: "Not Found", message: "Doctor no encontrado o inactivo." },
        { status: 404 },
      );
    }
  }

  // Calcular disponibilidad del día (filtra por doctor si llegó doctor_id).
  const avail = await computeAvailabilityForDate(dateStr, requestedDoctorId ?? null);

  // Si el día no tiene atención / es feriado → 409 con next_available_dates.
  if (avail.status !== "AVAILABLE") {
    return NextResponse.json(
      {
        error: "Conflict",
        message: avail.reason ?? "No hay atención para la fecha indicada.",
        available_slots: [],
        next_available_dates: avail.next_available_dates,
      },
      { status: 409 },
    );
  }

  // Inferir o validar el doctor a partir de los slots libres.
  let targetDoctorId: string;
  let doctorName: string;

  const shiftWithSlot = avail.shifts.find((s) => s.slots.includes(startTime));

  if (requestedDoctorId) {
    if (!shiftWithSlot || shiftWithSlot.doctor_id !== requestedDoctorId) {
      const free = freeSlotsForDoctor(avail.shifts, requestedDoctorId);
      return NextResponse.json(
        {
          error: "Bad Request",
          message: "El start_time no pertenece a un slot libre del doctor.",
          available_slots: free,
        },
        { status: 400 },
      );
    }
    targetDoctorId = requestedDoctorId;
    doctorName = shiftWithSlot.doctor_name;
  } else {
    if (!shiftWithSlot) {
      const allSlots = avail.shifts.flatMap((s) => s.slots);
      return NextResponse.json(
        {
          error: "Bad Request",
          message: "Ningún doctor atiende en ese start_time para la fecha.",
          available_slots: allSlots,
        },
        { status: 400 },
      );
    }
    targetDoctorId = shiftWithSlot.doctor_id;
    doctorName = shiftWithSlot.doctor_name;
    doctor = await prisma.doctor.findUnique({ where: { id: targetDoctorId } });
    if (!doctor) {
      return NextResponse.json(
        { error: "Not Found", message: "Doctor inferido no encontrado." },
        { status: 404 },
      );
    }
  }

  // Guard de narrowing: en ambas ramas `doctor` está garantizado no-null,
  // pero TS no narrowa el `let` a través de los bloques previos.
  if (!doctor) {
    return NextResponse.json(
      { error: "Not Found", message: "Doctor no encontrado." },
      { status: 404 },
    );
  }

  const slotDurationMin = doctor.slotDurationMin;

  // startAt / endAt en America/Lima → instante absoluto (UTC) para la DB.
  const startDt = combineDateAndTime(parseDateInLima(dateStr), startTime);
  const endDt = startDt.plus({ minutes: slotDurationMin });
  const startAtDate = startDt.toUTC().toJSDate();
  const endAtDate = endDt.toUTC().toJSDate();

  // Resolver/crear paciente.
  const whatsappNameValue = whatsappName?.trim() || null;
  const patient = await prisma.patient.upsert({
    where: { waId },
    update: whatsappNameValue ? { whatsappName: whatsappNameValue } : {},
    create: { waId, fullName: patientName, whatsappName: whatsappNameValue, attentionMode: "IA" },
  });

  // Insertar cita + actualizar paciente en transacción.
  try {
    const appointment = await prisma.$transaction(async (tx) => {
      const created = await tx.appointment.create({
        data: {
          patientId: patient.id,
          doctorId: targetDoctorId,
          startAt: startAtDate,
          endAt: endAtDate,
          status: "CONFIRMED",
          source: "WHATSAPP_AI",
          notes: notes?.trim() || null,
        },
      });
      await tx.patient.update({
        where: { id: patient.id },
        data: {
          fullName: patientName,
          nextAppointmentAt: startAtDate,
          ...(whatsappNameValue ? { whatsappName: whatsappNameValue } : {}),
          ...(autoHandoff ? { attentionMode: "HUMANO" as const } : {}),
        },
      });
      return created;
    });

    // Plantilla oficial de indicaciones del doctor.
    let template: KnowledgeItem | null = null;
    if (doctor.bookingTemplateKey) {
      template = await prisma.knowledgeItem.findUnique({
        where: { key: doctor.bookingTemplateKey },
      });
    }

    const attentionMode = autoHandoff ? "HUMANO" : patient.attentionMode;

    return NextResponse.json(
      {
        appointment_id: appointment.id,
        status: "CONFIRMED",
        doctor_name: doctorName,
        start_iso: startDt.toUTC().toISO(),
        end_iso: endDt.toUTC().toISO(),
        attention_mode: attentionMode,
        confirmation_template: template
          ? {
              description: template.description,
              media_type: template.mediaType,
              media_url: template.mediaUrl,
            }
          : null,
      },
      { status: 201 },
    );
  } catch (e) {
    if (isOverlapError(e)) {
      // El slot se ocupó entre la verificación y el insert (race).
      const free = freeSlotsForDoctor(avail.shifts, targetDoctorId).filter(
        (s) => s !== startTime,
      );
      return NextResponse.json(
        {
          error: "Conflict",
          message: "La cita choca con otra existente (slot ocupado).",
          available_slots: free,
        },
        { status: 409 },
      );
    }
    console.error("[appointments] error inesperado:", e);
    return NextResponse.json(
      { error: "Internal Server Error", message: "No se pudo crear la cita." },
      { status: 500 },
    );
  }
}
