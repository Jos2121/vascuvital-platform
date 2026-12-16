// src/components/admin/page-header.tsx
// Encabezado de página reutilizable con icono, título y subtítulo.
// Da un look moderno y consistente a todas las secciones del panel.
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

interface PageHeaderProps {
  icon: LucideIcon;
  title: string;
  description: string;
  /** Color de acento del icono (clases Tailwind). Por defecto esmeralda. */
  accent?: string;
  /** Acciones a la derecha (botones, etc.). */
  children?: ReactNode;
}

export function PageHeader({
  icon: Icon,
  title,
  description,
  accent = "bg-emerald-50 text-emerald-600 ring-emerald-100",
  children,
}: PageHeaderProps) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-center gap-3.5">
        <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ring-1 ${accent}`}>
          <Icon className="h-6 w-6" />
        </div>
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">{title}</h1>
          <p className="mt-0.5 text-sm text-slate-500">{description}</p>
        </div>
      </div>
      {children && <div className="flex items-center gap-2">{children}</div>}
    </div>
  );
}
