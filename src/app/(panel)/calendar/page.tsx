// src/app/(panel)/calendar/page.tsx
import { CalendarView } from "@/components/admin/calendar-view";

export const dynamic = "force-dynamic";

export default function CalendarPage() {
  return <CalendarView />;
}
