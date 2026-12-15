// GET /api/admin/settings — Devuelve configuración (Telegram + URLs + plantillas recordatorio).
// PATCH /api/admin/settings — Guarda TELEGRAM_BOT_TOKEN/CHAT_ID y REMINDER_TEMPLATES en AppSetting.
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/adminAuth";
import {
  DEFAULT_TEMPLATES,
  REMINDER_TEMPLATES_KEY,
  serializeTemplates,
  type ReminderTemplate,
} from "@/lib/reminderTemplate";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireSession();
  if (auth) return auth;
  const settings = await prisma.appSetting.findMany();
  const map = Object.fromEntries(settings.map((s) => [s.key, s.value]));
  // Las plantillas de recordatorio usan un valor por defecto si no están configuradas.
  if (!map[REMINDER_TEMPLATES_KEY]) {
    map[REMINDER_TEMPLATES_KEY] = serializeTemplates(DEFAULT_TEMPLATES);
  }
  return NextResponse.json({ settings: map });
}

const TemplateItemSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  template: z.string().min(1),
});

const PatchBody = z.object({
  TELEGRAM_BOT_TOKEN: z.string().optional(),
  TELEGRAM_CHAT_ID: z.string().optional(),
  REMINDER_TEMPLATES: z.array(TemplateItemSchema).optional(),
});

export async function PATCH(req: Request) {
  const auth = await requireSession();
  if (auth) return auth;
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

  for (const [key, value] of Object.entries(parsed.data)) {
    if (value === undefined) continue;
    // REMINDER_TEMPLATES es un array de objetos → serializar a JSON string.
    if (key === "REMINDER_TEMPLATES" && Array.isArray(value)) {
      const templates = value as ReminderTemplate[];
      await prisma.appSetting.upsert({
        where: { key: REMINDER_TEMPLATES_KEY },
        update: { value: serializeTemplates(templates) },
        create: { key: REMINDER_TEMPLATES_KEY, value: serializeTemplates(templates) },
      });
      continue;
    }
    await prisma.appSetting.upsert({
      where: { key },
      update: { value: String(value) },
      create: { key, value: String(value) },
    });
  }
  return NextResponse.json({ ok: true });
}
