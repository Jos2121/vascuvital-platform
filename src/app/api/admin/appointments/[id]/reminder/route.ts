// GET /api/admin/appointments/[id]/reminder
// Genera el mensaje de recordatorio para una cita usando la plantilla
// indicada (query param ?templateId=) o la primera plantilla configurada.
// Devuelve:
//   { message, whatsappUrl, imageUrl, templates, patient, doctor, appointment }
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/adminAuth";
import {
  DEFAULT_TEMPLATES,
  REMINDER_TEMPLATES_KEY,
  renderReminderTemplate,
  buildWhatsAppUrl,
  parseTemplates,
  type ReminderTemplate,
} from "@/lib/reminderTemplate";

export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const auth = await requireSession();
  if (auth) return auth;

  const { id } = await ctx.params;

  const appointment = await prisma.appointment.findUnique({
    where: { id },
    include: { doctor: true, patient: true },
  });
  if (!appointment) {
    return NextResponse.json({ error: "Not Found", message: "Cita no encontrada." }, { status: 404 });
  }

  // Cargar las plantillas configuradas (o usar las defaults).
  const templatesSetting = await prisma.appSetting.findUnique({
    where: { key: REMINDER_TEMPLATES_KEY },
  });
  const templates: ReminderTemplate[] = parseTemplates(templatesSetting?.value ?? null);

  // Seleccionar la plantilla: ?templateId=xxx o la primera.
  const url = new URL(req.url);
  const requestedTemplateId = url.searchParams.get("templateId");
  let selectedTemplate = templates[0];
  if (requestedTemplateId) {
    const found = templates.find((t) => t.id === requestedTemplateId);
    if (found) selectedTemplate = found;
  }

  // Renderizar el mensaje con la plantilla seleccionada.
  const message = renderReminderTemplate(selectedTemplate.template, {
    patient: appointment.patient,
    doctor: appointment.doctor,
    appointment,
  });

  // Imagen del doctor: si tiene bookingTemplateKey, buscar el KnowledgeItem.
  let imageUrl: string | null = null;
  if (appointment.doctor.bookingTemplateKey) {
    const knowledge = await prisma.knowledgeItem.findUnique({
      where: { key: appointment.doctor.bookingTemplateKey },
    });
    if (knowledge?.mediaType === "image" && knowledge.mediaUrl) {
      imageUrl = knowledge.mediaUrl;
    }
  }

  // URL de WhatsApp (modo móvil): el waId del paciente ya es numérico (sin "+").
  const whatsappUrl = buildWhatsAppUrl(appointment.patient.waId, message);

  return NextResponse.json({
    message,
    whatsappUrl,
    imageUrl,
    templates: templates.map((t) => ({ id: t.id, name: t.name })),
    selectedTemplateId: selectedTemplate.id,
    patient: {
      id: appointment.patient.id,
      waId: appointment.patient.waId,
      fullName: appointment.patient.fullName,
    },
    doctor: {
      id: appointment.doctor.id,
      name: appointment.doctor.name,
      specialty: appointment.doctor.specialty,
      cmp: appointment.doctor.cmp,
      rne: appointment.doctor.rne,
    },
    appointment: {
      id: appointment.id,
      startAt: appointment.startAt,
      status: appointment.status,
    },
  });
}
