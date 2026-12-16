// src/components/admin/settings-view.tsx — Endpoints para n8n + Telegram + Plantillas.
"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Copy, Check, Send, Link as LinkIcon, MessageSquare, Bell, RotateCcw, Plus, Trash2 } from "lucide-react";
import {
  DEFAULT_TEMPLATES,
  TEMPLATE_VARIABLES,
  type ReminderTemplate,
} from "@/lib/reminderTemplate";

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
  POST: "bg-emerald-100 text-emerald-700",
  PATCH: "bg-amber-100 text-amber-700",
  DELETE: "bg-red-100 text-red-700",
};

function genId() {
  return "tpl_" + Math.random().toString(36).slice(2, 10);
}

export function SettingsView() {
  const [origin, setOrigin] = useState("");
  const [tgToken, setTgToken] = useState("");
  const [tgChatId, setTgChatId] = useState("");
  const [templates, setTemplates] = useState<ReminderTemplate[]>(DEFAULT_TEMPLATES);
  const [selectedId, setSelectedId] = useState<string>(DEFAULT_TEMPLATES[0].id);
  const [copied, setCopied] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savingTemplates, setSavingTemplates] = useState(false);
  const [savedTemplates, setSavedTemplates] = useState(false);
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
        // Cargar plantillas (REMINDER_TEMPLATES es un JSON string).
        const raw = data.settings?.REMINDER_TEMPLATES;
        if (raw) {
          try {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed) && parsed.length > 0) {
              setTemplates(parsed);
              setSelectedId(parsed[0].id);
            }
          } catch {
            // Si el JSON es inválido, mantener los defaults.
          }
        }
      }
    })();
  }, []);

  const selectedTemplate = templates.find((t) => t.id === selectedId) ?? templates[0];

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

  // ── Plantillas ────────────────────────────────────────────────────────
  async function saveTemplates() {
    setSavingTemplates(true);
    setSavedTemplates(false);
    await fetch("/api/admin/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ REMINDER_TEMPLATES: templates }),
    });
    setSavingTemplates(false);
    setSavedTemplates(true);
    setTimeout(() => setSavedTemplates(false), 2000);
  }

  function updateSelectedTemplate(field: "name" | "template", value: string) {
    setTemplates((prev) =>
      prev.map((t) => (t.id === selectedId ? { ...t, [field]: value } : t))
    );
  }

  function addTemplate() {
    const newTpl: ReminderTemplate = {
      id: genId(),
      name: "Nueva plantilla",
      template: "[{{patient_name}}], tienes reservada una cita médica con el {{doctor_name}}, médico cirujano especialista {{doctor_specialty}}, con CMP {{doctor_cmp}} – RNE {{doctor_rne}}, para el día {{appointment_datetime}}, en:\n\n🏥 Lugar de atención:\n🛑 Pueblo Libre – Lima\n↪️ Av. Brasil N.º 2730, Edificio Qualis, Consultorio 502.\n\n📍Referencia:\nhttps://maps.app.goo.gl/vVqPq99NSLFSAqcM9\n\n¿Nos podría confirmar su asistencia?",
    };
    setTemplates((prev) => [...prev, newTpl]);
    setSelectedId(newTpl.id);
  }

  function deleteTemplate(id: string) {
    if (templates.length <= 1) return; // No eliminar la última.
    setTemplates((prev) => prev.filter((t) => t.id !== id));
    if (selectedId === id) {
      const remaining = templates.filter((t) => t.id !== id);
      if (remaining.length > 0) setSelectedId(remaining[0].id);
    }
  }

  function insertVariable(token: string) {
    if (!selectedTemplate) return;
    updateSelectedTemplate("template", selectedTemplate.template + token);
  }

  function resetTemplates() {
    setTemplates(DEFAULT_TEMPLATES);
    setSelectedId(DEFAULT_TEMPLATES[0].id);
  }

  return (
    <div className="space-y-6">
      {/* Endpoints para n8n */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-100">
              <LinkIcon className="h-5 w-5 text-emerald-600" />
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
              <div key={ep.path} className="group flex items-center gap-3 rounded-lg border border-slate-200 p-3 transition-colors hover:border-emerald-300 hover:bg-emerald-50/30">
                <span className={`shrink-0 rounded-md px-2.5 py-1 text-xs font-bold ${METHOD_COLORS[ep.method]}`}>{ep.method}</span>
                <code className="flex-1 truncate text-sm text-slate-700">{fullUrl}</code>
                <span className="hidden text-xs text-slate-400 md:inline">{ep.desc}</span>
                <button
                  onClick={() => copy(fullUrl, ep.path)}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-emerald-100 hover:text-emerald-600"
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

      {/* Plantillas de recordatorio */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-100">
                <Bell className="h-5 w-5 text-emerald-600" />
              </div>
              <div>
                <CardTitle>Plantillas de recordatorio</CardTitle>
                <CardDescription>
                  Mensajes que se generan al pulsar “Enviar recordatorio” en una cita del calendario. Soporta múltiples plantillas (una por doctor o tipo de mensaje).
                </CardDescription>
              </div>
            </div>
            <Button variant="outline" size="sm" onClick={addTemplate} className="gap-1.5">
              <Plus className="h-4 w-4" /> Nueva plantilla
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-5">
          {/* Selector de plantilla */}
          <div className="flex flex-wrap items-center gap-2">
            {templates.map((t) => (
              <div key={t.id} className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setSelectedId(t.id)}
                  className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                    t.id === selectedId
                      ? "bg-emerald-600 text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {t.name || "Sin nombre"}
                </button>
                {templates.length > 1 && (
                  <button
                    type="button"
                    onClick={() => deleteTemplate(t.id)}
                    className="flex h-6 w-6 items-center justify-center rounded text-slate-400 hover:bg-red-100 hover:text-red-600"
                    title="Eliminar plantilla"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>

          {/* Variables disponibles */}
          <div className="space-y-2">
            <Label>Variables disponibles</Label>
            <div className="flex flex-wrap gap-2">
              {TEMPLATE_VARIABLES.map((v) => (
                <button
                  key={v.token}
                  type="button"
                  onClick={() => insertVariable(v.token)}
                  title={v.label}
                  className="rounded-md bg-slate-100 px-2.5 py-1.5 font-mono text-xs text-slate-600 transition-colors hover:bg-emerald-100 hover:text-emerald-700"
                >
                  {v.token}
                </button>
              ))}
            </div>
            <p className="text-xs text-slate-400">Pulsa una variable para insertarla al final de la plantilla seleccionada.</p>
          </div>

          {/* Editor de la plantilla seleccionada */}
          {selectedTemplate && (
            <div className="space-y-3">
              <div className="space-y-2">
                <Label>Nombre de la plantilla</Label>
                <Input
                  value={selectedTemplate.name}
                  onChange={(e) => updateSelectedTemplate("name", e.target.value)}
                  placeholder="Ej. Plantilla general, Dra. Cindy..."
                />
              </div>
              <div className="space-y-2">
                <Label>Texto de la plantilla</Label>
                <Textarea
                  value={selectedTemplate.template}
                  onChange={(e) => updateSelectedTemplate("template", e.target.value)}
                  rows={12}
                  className="min-h-[220px] font-mono text-xs whitespace-pre-wrap"
                />
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <Button onClick={saveTemplates} disabled={savingTemplates} className="gap-2">
              {savingTemplates ? "Guardando…" : "Guardar plantillas"}
            </Button>
            <button
              type="button"
              onClick={resetTemplates}
              className="flex items-center gap-1.5 text-xs font-medium text-slate-400 transition-colors hover:text-slate-600"
            >
              <RotateCcw className="h-3 w-3" /> Restaurar defaults
            </button>
            {savedTemplates && (
              <span className="flex items-center gap-1.5 text-sm text-emerald-600">
                <Check className="h-4 w-4" /> Guardado
              </span>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
