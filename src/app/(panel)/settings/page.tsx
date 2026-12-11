// src/app/(panel)/settings/page.tsx
import { SettingsView } from "@/components/admin/settings-view";

export const dynamic = "force-dynamic";

export default function SettingsPage() {
  return (
    <div>
      <h1 className="mb-4 text-xl font-bold text-slate-900">Integraciones</h1>
      <SettingsView />
    </div>
  );
}
