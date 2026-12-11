// src/lib/telegram.ts
// Notificaciones opcionales a Telegram. SPEC.md §5 (handoff): si existen
// TELEGRAM_BOT_TOKEN y TELEGRAM_CHAT_ID (en AppSetting o .env), envía una
// alerta. NUNCA rompe el flujo principal si Telegram falla (try/catch + log).

import type { PrismaClient } from "@prisma/client";

interface TelegramConfig {
  botToken: string;
  chatId: string;
}

/**
 * Resuelve la configuración de Telegram: prioriza variables de entorno y,
 * si faltan, consulta la tabla AppSetting.
 */
async function getTelegramConfig(
  prisma: PrismaClient,
): Promise<TelegramConfig | null> {
  let botToken = process.env.TELEGRAM_BOT_TOKEN;
  let chatId = process.env.TELEGRAM_CHAT_ID;

  if (!botToken || !chatId) {
    try {
      const settings = await prisma.appSetting.findMany({
        where: { key: { in: ["TELEGRAM_BOT_TOKEN", "TELEGRAM_CHAT_ID"] } },
      });
      const map = new Map(settings.map((s) => [s.key, s.value]));
      botToken = botToken || map.get("TELEGRAM_BOT_TOKEN");
      chatId = chatId || map.get("TELEGRAM_CHAT_ID");
    } catch {
      // Si la DB no está disponible, no rompemos el flujo.
      return null;
    }
  }

  if (!botToken || !chatId) return null;
  return { botToken, chatId };
}

/**
 * Envía un mensaje de texto a Telegram. Devuelve true si se envió correctamente,
 * false en caso contrario (config ausente o error de red). Nunca lanza.
 */
export async function sendTelegramAlert(
  prisma: PrismaClient,
  text: string,
): Promise<boolean> {
  try {
    const cfg = await getTelegramConfig(prisma);
    if (!cfg) return false;

    const url = `https://api.telegram.org/bot${cfg.botToken}/sendMessage`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: cfg.chatId,
        text,
        // Texto plano (sin parse_mode) para evitar fallos por caracteres sin escapar.
      }),
    });

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      console.error(
        `[telegram] error al enviar: HTTP ${res.status}`,
        body.slice(0, 200),
      );
      return false;
    }
    return true;
  } catch (e) {
    console.error("[telegram] excepción:", e);
    return false;
  }
}
