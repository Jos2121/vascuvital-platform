// src/components/admin/settings-view.tsx — Endpoints para n8n + Telegram.
"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Copy, Check, Send, Link as LinkIcon, MessageSquare } from "lucide-react";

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

const METHOD_COLORS: Record<string, string> = {
  GET: "bg-emerald-100 text-emerald-700",
  POST: "bg-blue-100 text-blue-700",
  PATCH: "bg-amber-100 text-amber-700",
  DELETE: "bg-red-100 text-red-700",
};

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
    setTestMsg(res.ok ? "✅ Mensaje enviado correctamente." : `❌ ${data.message ?? "Error."}`);
    setTesting(false);
  }

  return (
    <div className="space-y-6">
      {/* Endpoints para n8n */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-100">
              <LinkIcon className="h-5 w-5 text-blue-600" />
            </div>
            <div>
              <CardTitle>Endpoints para n8n</CardTitle>
              <CardDescription>Autenticación: header <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-mono text-slate-700">X-API-Key</code> con el valor de <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-mono text-slate-700">N8N_API_KEY</code></CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-2">
          {ENDPOINTS.map((ep) => {
            const fullUrl = `${origin}${ep.path}`;
            return (
              <div key={ep.path} className="group flex items-center gap-3 rounded-lg border border-slate-200 p-3 transition-colors hover:border-blue-300 hover:bg-blue-50/30">
                <span className={`shrink-0 rounded-md px-2.5 py-1 text-xs font-bold ${METHOD_COLORS[ep.method]}`}>{ep.method}</span>
                <code className="flex-1 truncate text-sm text-slate-700">{fullUrl}</code>
                <span className="hidden text-xs text-slate-400 md:inline">{ep.desc}</span>
                <button
                  onClick={() => copy(fullUrl, ep.path)}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-blue-100 hover:text-blue-600"
                >
                  {copied === ep.path ? <Check className="h-4 w-4 text-emerald-500" /> : <Copy className="h-4 w-4" />}
                </button>
              </div>
            );
          })}
        </CardContent>
      </Card>

      {/* Telegram */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-cyan-100">
              <MessageSquare className="h-5 w-5 text-cyan-600" />
            </div>
            <div>
              <CardTitle>Alertas de Telegram</CardTitle>
              <CardDescription>Configuración opcional. Se usa al derivar pacientes a humano (handoff).</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>Bot Token</Label>
              <Input value={tgToken} onChange={(e) => setTgToken(e.target.value)} placeholder="123456:ABC-DEF…" />
            </div>
            <div className="space-y-2">
              <Label>Chat ID</Label>
              <Input value={tgChatId} onChange={(e) => setTgChatId(e.target.value)} placeholder="-1001234567890" />
            </div>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button onClick={saveTelegram} disabled={saving} className="gap-2">
              {saving ? "Guardando…" : "Guardar"}
            </Button>
            <Button variant="outline" onClick={testTelegram} disabled={testing} className="gap-2">
              <Send className="h-4 w-4" />
              {testing ? "Enviando…" : "Enviar prueba"}
            </Button>
          </div>
          {testMsg && (
            <div className={`rounded-lg px-4 py-3 text-sm ${testMsg.startsWith("✅") ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"}`}>
              {testMsg}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
