// src/app/(panel)/schedules/page.tsx
import { SchedulesView } from "@/components/admin/schedules-view";

export const dynamic = "force-dynamic";

export default function SchedulesPage() {
  return (
    <div>
      <h1 className="mb-4 text-xl font-bold text-slate-900">Horarios y Feriados</h1>
      <SchedulesView />
    </div>
  );
}
