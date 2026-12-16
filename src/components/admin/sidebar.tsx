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
        className="fixed left-4 top-4 z-50 rounded-2xl border border-slate-200/70 bg-white/80 p-2.5 shadow-lg shadow-slate-900/5 backdrop-blur transition-all hover:bg-white active:scale-95 lg:hidden"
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

      {/* Sidebar: flotante con esquinas redondeadas en desktop; overlay full-height en móvil */}
      <aside
        onMouseEnter={() => setExpanded(true)}
        onMouseLeave={() => setExpanded(false)}
        className={cn(
          "fixed left-0 top-0 z-40 flex flex-col overflow-hidden transition-all duration-300 ease-out",
          // Desktop: tarjeta flotante con márgenes y sombra.
          "lg:inset-y-3 lg:left-3 lg:rounded-3xl lg:border lg:border-slate-200/60 lg:bg-white/70 lg:shadow-[0_8px_40px_-12px_rgba(15,23,42,0.18)] lg:backdrop-blur-xl",
          // Móvil: overlay de altura completa.
          "h-screen lg:h-auto",
          // Ancho: expandido en hover / colapsado por defecto en desktop.
          expanded ? "lg:w-64" : "lg:w-16",
          mobileOpen ? "w-64 translate-x-0 bg-white/95 backdrop-blur-xl" : "-translate-x-full lg:translate-x-0",
        )}
      >
        {/* Logo / header */}
        <div className={cn(
          "flex h-16 shrink-0 items-center gap-3 px-4 transition-all lg:h-[4.25rem]",
          !expanded && "lg:justify-center lg:px-0",
        )}>
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-400 via-emerald-500 to-teal-600 shadow-lg shadow-emerald-500/30 ring-1 ring-white/40">
            <HeartPulse className="h-5 w-5 text-white" />
          </div>
          <div className={cn("min-w-0 overflow-hidden transition-all", !expanded && "lg:hidden")}>
            <p className="truncate text-[15px] font-bold tracking-tight text-slate-900">Vascuvital</p>
            <p className="truncate text-[11px] font-medium text-emerald-600/80">Panel administrativo</p>
          </div>
        </div>

        {/* Navegación */}
        <nav className="flex flex-1 flex-col gap-1.5 overflow-y-auto px-3 py-2">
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
                  "group relative flex items-center gap-3 rounded-2xl px-3 py-2.5 text-sm font-medium transition-all duration-200",
                  !expanded && "lg:justify-center lg:px-0",
                  active
                    ? "bg-gradient-to-r from-emerald-500 to-teal-500 text-white shadow-lg shadow-emerald-500/30"
                    : "text-slate-500 hover:bg-slate-100/80 hover:text-slate-900",
                )}
              >
                <span
                  className={cn(
                    "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-all duration-200",
                    active
                      ? "bg-white/20 text-white"
                      : "text-slate-400 group-hover:bg-white group-hover:text-emerald-600 group-hover:shadow-sm",
                  )}
                >
                  <Icon className="h-[18px] w-[18px]" />
                </span>
                <span className={cn("truncate transition-all", !expanded && "lg:hidden")}>
                  {item.label}
                </span>
                {/* Chevron sutil en ítem activo */}
                {active && expanded && (
                  <span className="ml-auto h-1.5 w-1.5 rounded-full bg-white/90" />
                )}
              </Link>
            );
          })}
        </nav>

        {/* Footer */}
        <div className={cn(
          "shrink-0 px-4 pb-4 pt-2 transition-all",
          !expanded && "lg:px-2",
        )}>
          <div className={cn(
            "rounded-2xl bg-slate-100/70 p-3 transition-all",
            !expanded && "lg:flex lg:justify-center lg:p-2",
          )}>
            <p className={cn("truncate text-[11px] font-semibold text-slate-700", !expanded && "lg:hidden")}>
              Vascuvital Cirugía Cardiovascular
            </p>
            <p className={cn("mt-0.5 truncate text-[11px] text-slate-400", !expanded && "lg:hidden")}>
              Pueblo Libre, Lima · 2026
            </p>
            {/* Versión colapsada: solo un punto decorativo */}
            <div className={cn("hidden lg:flex lg:justify-center", expanded && "lg:hidden")}>
              <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-sm shadow-emerald-400/50" />
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}
