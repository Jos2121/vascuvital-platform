// src/app/(panel)/settings/page.tsx
import { SettingsView } from "@/components/admin/settings-view";

export const dynamic = "force-dynamic";

export default function SettingsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Integraciones</h1>
        <p className="mt-1 text-sm text-slate-500">Endpoints para n8n y configuración de alertas Telegram</p>
      </div>
      <SettingsView />
    </div>
  );
}
