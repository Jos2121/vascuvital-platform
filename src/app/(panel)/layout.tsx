// src/app/(panel)/layout.tsx — Layout del panel con sidebar.
import { Sidebar } from "@/components/admin/sidebar";
import { Topbar } from "@/components/admin/topbar";

export const dynamic = "force-dynamic";

export default function PanelLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-emerald-50/40">
      <Sidebar />
      <div className="flex min-h-screen flex-col lg:pl-[4.75rem]">
        <Topbar />
        <main className="flex-1 px-4 pb-4 pt-2 md:px-6 md:pb-6 lg:px-8 lg:pb-8">{children}</main>
      </div>
    </div>
  );
}
