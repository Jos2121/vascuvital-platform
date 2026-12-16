// src/components/admin/sidebar.tsx
"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CalendarDays,
  Users,
  Clock,
  BookOpen,
  Settings,
  HeartPulse,
  Menu,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/calendar", label: "Agenda", icon: CalendarDays },
  { href: "/patients", label: "Pacientes", icon: Users },
  { href: "/schedules", label: "Horarios", icon: Clock },
  { href: "/knowledge", label: "Plantillas", icon: BookOpen },
  { href: "/settings", label: "Integraciones", icon: Settings },
];

export function Sidebar() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  // En desktop, el sidebar está colapsado por defecto (solo iconos) y se
  // expande al pasar el mouse por encima. En móvil es un overlay.
  const [expanded, setExpanded] = useState(false);

  // Cerrar el overlay móvil al cambiar de ruta.
  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  return (
    <>
      {/* Botón hamburguesa (solo móvil) */}
      <button
        className="fixed left-4 top-4 z-50 rounded-xl border border-slate-200 bg-white p-2.5 shadow-sm transition-all hover:bg-slate-50 active:scale-95 lg:hidden"
        onClick={() => setMobileOpen(!mobileOpen)}
        aria-label="Menú"
      >
        {mobileOpen ? <X className="h-5 w-5 text-slate-700" /> : <Menu className="h-5 w-5 text-slate-700" />}
      </button>

      {/* Overlay móvil */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/40 backdrop-blur-sm lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Sidebar desktop (colapsable por hover) + móvil (overlay) */}
      <aside
        onMouseEnter={() => setExpanded(true)}
        onMouseLeave={() => setExpanded(false)}
        className={cn(
          "fixed inset-y-0 left-0 z-40 flex flex-col border-r border-slate-200 bg-white transition-all duration-300 ease-out",
          // Ancho: expandido en hover / colapsado por defecto en desktop; en móvil depende de mobileOpen.
          "lg:w-64",
          expanded ? "lg:w-64" : "lg:w-20",
          mobileOpen ? "w-64 translate-x-0" : "-translate-x-full lg:translate-x-0",
        )}
      >
        {/* Logo / header */}
        <div className={cn(
          "flex h-16 shrink-0 items-center gap-3 border-b border-slate-100 px-5 transition-all",
          !expanded && "lg:justify-center lg:px-0",
        )}>
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 shadow-lg shadow-emerald-500/30 ring-1 ring-white/20">
            <HeartPulse className="h-5 w-5 text-white" />
          </div>
          <div className={cn("min-w-0 overflow-hidden transition-all", !expanded && "lg:hidden")}>
            <p className="truncate text-sm font-bold tracking-tight text-slate-900">Vascuvital</p>
            <p className="truncate text-[11px] text-slate-400">Panel administrativo</p>
          </div>
        </div>

        {/* Navegación */}
        <nav className="flex-1 space-y-1 overflow-y-auto p-3">
          {NAV.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href || pathname.startsWith(item.href + "/");
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                title={item.label}
                className={cn(
                  "group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all",
                  !expanded && "lg:justify-center lg:px-0",
                  active
                    ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-100"
                    : "text-slate-500 hover:bg-slate-50 hover:text-slate-900",
                )}
              >
                <Icon className={cn(
                  "h-5 w-5 shrink-0 transition-colors",
                  active ? "text-emerald-600" : "text-slate-400 group-hover:text-slate-700",
                )} />
                <span className={cn("truncate transition-all", !expanded && "lg:hidden")}>
                  {item.label}
                </span>
                {/* Indicador activo (barra lateral) */}
                {active && (
                  <span className="absolute left-0 h-8 w-1 -translate-x-3 rounded-r-full bg-emerald-500 lg:block" />
                )}
              </Link>
            );
          })}
        </nav>

        {/* Footer */}
        <div className={cn(
          "shrink-0 border-t border-slate-100 p-4 transition-all",
          !expanded && "lg:p-3",
        )}>
          <p className={cn("truncate text-[11px] font-medium text-slate-500", !expanded && "lg:hidden")}>
            Vascuvital Cirugía Cardiovascular
          </p>
          <p className={cn("mt-0.5 truncate text-[11px] text-slate-400", !expanded && "lg:hidden")}>
            Pueblo Libre, Lima · 2026
          </p>
          {/* Versión colapsada: solo un punto decorativo */}
          <div className={cn("hidden lg:flex lg:justify-center", expanded && "lg:hidden")}>
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
          </div>
        </div>
      </aside>
    </>
  );
}
