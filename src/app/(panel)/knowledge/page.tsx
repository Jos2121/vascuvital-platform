// src/app/(panel)/knowledge/page.tsx
import { KnowledgeView } from "@/components/admin/knowledge-view";

export const dynamic = "force-dynamic";

export default function KnowledgePage() {
  return (
    <div>
      <h1 className="mb-4 text-xl font-bold text-slate-900">Plantillas y Precios</h1>
      <KnowledgeView />
    </div>
  );
}
