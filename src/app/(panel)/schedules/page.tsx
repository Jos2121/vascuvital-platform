// src/app/(panel)/schedules/page.tsx
import { SchedulesView } from "@/components/admin/schedules-view";
import { PageHeader } from "@/components/admin/page-header";
import { Clock } from "lucide-react";

export const dynamic = "force-dynamic";

export default function SchedulesPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        icon={Clock}
        title="Horarios y Feriados"
        description="Turnos semanales por doctor, feriados y excepciones"
        accent="bg-emerald-50 text-emerald-600 ring-emerald-100"
      />
      <SchedulesView />
    </div>
  );
}
