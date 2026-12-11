// POST /api/admin/telegram/test — Envía un mensaje de prueba a Telegram.
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/adminAuth";
import { sendTelegramAlert } from "@/lib/telegram";

export const dynamic = "force-dynamic";

export async function POST() {
  const auth = await requireSession();
  if (auth) return auth;

  const sent = await sendTelegramAlert(
    prisma,
    "✅ Prueba de Telegram — Vascuvital Platform.\nSi recibiste este mensaje, la integración funciona correctamente.",
  );

  if (!sent) {
    return NextResponse.json(
      { ok: false, message: "No se pudo enviar. Verifica TELEGRAM_BOT_TOKEN y TELEGRAM_CHAT_ID." },
      { status: 400 },
    );
  }
  return NextResponse.json({ ok: true, message: "Mensaje de prueba enviado." });
}
