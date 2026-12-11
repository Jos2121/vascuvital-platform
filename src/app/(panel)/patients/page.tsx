// src/app/(panel)/patients/page.tsx
import { PatientsView } from "@/components/admin/patients-view";

export const dynamic = "force-dynamic";

export default function PatientsPage() {
  return <PatientsView />;
}
