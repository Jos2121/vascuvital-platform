// src/app/login/page.tsx — Página de login del panel.
import { LoginForm } from "@/components/admin/login-form";

export const dynamic = "force-dynamic";

export default function LoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <h1 className="text-2xl font-bold text-slate-900">Vascuvital</h1>
          <p className="text-sm text-slate-500">Cirugía Cardiovascular · Panel administrativo</p>
        </div>
        <LoginForm />
      </div>
    </main>
  );
}
