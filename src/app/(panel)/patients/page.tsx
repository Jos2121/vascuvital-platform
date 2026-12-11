// src/app/(panel)/patients/page.tsx
import { PatientsView } from "@/components/admin/patients-view";

export const dynamic = "force-dynamic";

export default function PatientsPage() {
  return (
    <div>
      <h1 className="mb-4 text-xl font-bold text-slate-900">Pacientes</h1>
      <PatientsView />
    </div>
  );
}
