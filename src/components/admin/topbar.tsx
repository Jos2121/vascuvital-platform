// src/components/admin/topbar.tsx
"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { LogOut, User } from "lucide-react";
import { Button } from "@/components/ui/button";

export function Topbar() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [userName, setUserName] = useState("Administrador");

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.user?.name) setUserName(data.user.name);
      })
      .catch(() => {});
  }, []);

  async function logout() {
    setLoading(true);
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  const initials = userName
    .split(" ")
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-slate-200/60 bg-white/60 px-4 backdrop-blur-xl md:px-6 lg:ml-0">
      <div className="lg:ml-0" />
      <div className="flex items-center gap-2.5">
        <div className="flex items-center gap-2.5 rounded-full border border-slate-200/70 bg-white/70 py-1 pl-1 pr-3.5 shadow-sm">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-emerald-500 to-teal-600 text-[11px] font-bold text-white shadow-sm shadow-emerald-600/30">
            {initials || <User className="h-4 w-4" />}
          </div>
          <span className="hidden text-sm font-medium text-slate-700 sm:inline">{userName}</span>
        </div>
        <Button
          variant="ghost"
          size="sm"
          onClick={logout}
          disabled={loading}
          className="gap-2 text-slate-500 hover:bg-red-50 hover:text-red-600"
        >
          <LogOut className="h-4 w-4" />
          <span className="hidden sm:inline">Salir</span>
        </Button>
      </div>
    </header>
  );
}
