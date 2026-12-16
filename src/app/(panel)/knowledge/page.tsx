// src/app/(panel)/knowledge/page.tsx
import { KnowledgeView } from "@/components/admin/knowledge-view";
import { PageHeader } from "@/components/admin/page-header";
import { BookOpen } from "lucide-react";

export const dynamic = "force-dynamic";

export default function KnowledgePage() {
  return (
    <div className="space-y-6">
      <PageHeader
        icon={BookOpen}
        title="Plantillas y Precios"
        description="Base de conocimiento para el agente de WhatsApp (n8n)"
        accent="bg-teal-50 text-teal-600 ring-teal-100"
      />
      <KnowledgeView />
    </div>
  );
}
