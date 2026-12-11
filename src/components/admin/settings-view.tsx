// src/components/admin/settings-view.tsx — Endpoints para n8n + Telegram.
"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Copy, Check, Send } from "lucide-react";

const ENDPOINTS = [
  { method: "GET", path: "/api/health", desc: "Health check (público)" },
  { method: "POST", path: "/api/v1/patients/resolve", desc: "Resolver/crear paciente por WhatsApp ID" },
  { method: "GET", path: "/api/v1/availability", desc: "Disponibilidad de slots por fecha" },
  { method: "POST", path: "/api/v1/appointments", desc: "Crear cita (con auto_handoff)" },
  { method: "PATCH", path: "/api/v1/patients/[waId]/handoff", desc: "Handoff a humano + alerta Telegram" },
  { method: "GET", path: "/api/v1/knowledge", desc: "Búsqueda en base de conocimiento" },
  { method: "GET", path: "/api/v1/followups/pending", desc: "Seguimientos pendientes" },
  { method: "PATCH", path: "/api/v1/patients/[waId]/followups", desc: "Actualizar seguimientos" },
];

export function SettingsView() {
  const [origin, setOrigin] = useState("");
  const [tgToken, setTgToken] = useState("");
  const [tgChatId, setTgChatId] = useState("");
  const [copied, setCopied] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testMsg, setTestMsg] = useState<string | null>(null);

  useEffect(() => {
    setOrigin(window.location.origin);
    (async () => {
      const res = await fetch("/api/admin/settings");
      if (res.ok) {
        const data = await res.json();
        setTgToken(data.settings?.TELEGRAM_BOT_TOKEN ?? "");
        setTgChatId(data.settings?.TELEGRAM_CHAT_ID ?? "");
      }
    })();
  }, []);

  function copy(text: string, id: string) {
    navigator.clipboard.writeText(text);
    setCopied(id);
    setTimeout(() => setCopied(null), 1500);
  }

  async function saveTelegram() {
    setSaving(true);
    await fetch("/api/admin/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ TELEGRAM_BOT_TOKEN: tgToken, TELEGRAM_CHAT_ID: tgChatId }),
    });
    setSaving(false);
  }

  async function testTelegram() {
    setTesting(true);
    setTestMsg(null);
    const res = await fetch("/api/admin/telegram/test", { method: "POST" });
    const data = await res.json();
    setTestMsg(res.ok ? "✅ Mensaje enviado." : `❌ ${data.message ?? "Error."}`);
    setTesting(false);
  }

  return (
    <div className="space-y-6">
      {/* Endpoints para n8n */}
      <Card>
        <CardHeader>
          <CardTitle>Endpoints para n8n</CardTitle>
          <CardDescription>
            Autenticación: header <code className="rounded bg-slate-100 px-1">X-API-Key</code> con el valor de <code className="rounded bg-slate-100 px-1">N8N_API_KEY</code>.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {ENDPOINTS.map((ep) => {
            const fullUrl = `${origin}${ep.path}`;
            return (
              <div key={ep.path} className="flex flex-wrap items-center gap-2 rounded-md border p-2.5">
                <span className="rounded bg-slate-800 px-2 py-0.5 text-xs font-bold text-white">{ep.method}</span>
                <code className="flex-1 text-sm text-slate-700">{fullUrl}</code>
                <span className="text-xs text-slate-400">{ep.desc}</span>
                <Button variant="ghost" size="icon" onClick={() => copy(fullUrl, ep.path)}>
                  {copied === ep.path ? <Check className="h-4 w-4 text-emerald-500" /> : <Copy className="h-4 w-4" />}
                </Button>
              </div>
            );
          })}
        </CardContent>
      </Card>

      {/* Telegram */}
      <Card>
        <CardHeader>
          <CardTitle>Alertas de Telegram</CardTitle>
          <CardDescription>
            Configuración opcional. Se usa al derivar pacientes a humano (handoff).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Bot Token</Label>
              <Input value={tgToken} onChange={(e) => setTgToken(e.target.value)} placeholder="123456:ABC-DEF…" />
            </div>
            <div className="space-y-1.5">
              <Label>Chat ID</Label>
              <Input value={tgChatId} onChange={(e) => setTgChatId(e.target.value)} placeholder="-1001234567890" />
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button onClick={saveTelegram} disabled={saving}>
              {saving ? "Guardando…" : "Guardar"}
            </Button>
            <Button variant="outline" onClick={testTelegram} disabled={testing}>
              <Send className="h-4 w-4" />
              {testing ? "Enviando…" : "Enviar prueba"}
            </Button>
          </div>
          {testMsg && <p className="text-sm text-slate-600">{testMsg}</p>}
        </CardContent>
      </Card>
    </div>
  );
}
