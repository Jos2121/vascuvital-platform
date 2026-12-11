// src/app/(panel)/knowledge/page.tsx
import { KnowledgeView } from "@/components/admin/knowledge-view";

export const dynamic = "force-dynamic";

export default function KnowledgePage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Plantillas y Precios</h1>
        <p className="mt-1 text-sm text-slate-500">Base de conocimiento para el agente de WhatsApp (n8n)</p>
      </div>
      <KnowledgeView />
    </div>
  );
}
