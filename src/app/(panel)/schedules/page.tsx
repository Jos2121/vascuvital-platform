// src/app/(panel)/schedules/page.tsx
import { SchedulesView } from "@/components/admin/schedules-view";

export const dynamic = "force-dynamic";

export default function SchedulesPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Horarios y Feriados</h1>
        <p className="mt-1 text-sm text-slate-500">Turnos semanales por doctor, feriados y excepciones</p>
      </div>
      <SchedulesView />
    </div>
  );
}
