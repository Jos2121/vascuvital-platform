// src/app/(panel)/settings/page.tsx
import { SettingsView } from "@/components/admin/settings-view";
import { PageHeader } from "@/components/admin/page-header";
import { Settings } from "lucide-react";

export const dynamic = "force-dynamic";

export default function SettingsPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        icon={Settings}
        title="Integraciones"
        description="Endpoints para n8n y configuración de alertas Telegram"
        accent="bg-slate-100 text-slate-600 ring-slate-200"
      />
      <SettingsView />
    </div>
  );
}
