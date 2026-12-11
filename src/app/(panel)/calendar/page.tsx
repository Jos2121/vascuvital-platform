// src/app/(panel)/calendar/page.tsx
import { CalendarView } from "@/components/admin/calendar-view";

export const dynamic = "force-dynamic";

export default function CalendarPage() {
  return (
    <div>
      <h1 className="mb-4 text-xl font-bold text-slate-900">Agenda</h1>
      <CalendarView />
    </div>
  );
}
