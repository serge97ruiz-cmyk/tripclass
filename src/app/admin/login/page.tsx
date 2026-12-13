import type { Metadata } from "next";
import { Suspense } from "react";
import { Logo } from "@/components/layout/logo";
import { Alert } from "@/components/ui/misc";
import { authMode } from "@/lib/auth/session";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Acceso administración", robots: { index: false, follow: false } };

export default function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  return (
    <main id="contenido" className="flex min-h-dvh items-center justify-center bg-surface px-4">
      <div className="w-full max-w-sm rounded-2xl border border-border bg-white p-8 shadow-sm">
        <Logo className="mb-6" />
        <h1 className="text-xl font-bold">Panel de administración</h1>
        <p className="mb-6 mt-1 text-sm text-muted">Acceso restringido al equipo de TripClass.</p>
        <Suspense fallback={null}>
          <LoginNotice searchParams={searchParams} />
        </Suspense>
        <LoginForm />
      </div>
    </main>
  );
}

async function LoginNotice({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const mode = authMode();
  return (
    <div className="mb-4 space-y-3">
      {error === "forbidden" && <Alert variant="error" title="Tu cuenta no tiene permisos de administración." />}
      {mode === "disabled" && (
        <Alert variant="warning" title="Acceso no configurado">
          Configura Supabase o, en local, las variables DEMO_ADMIN_EMAIL, DEMO_ADMIN_PASSWORD y AUTH_SECRET (ver README).
        </Alert>
      )}
      {mode === "demo" && <Alert variant="info" title="Modo demo">Los cambios se guardan en memoria y se pierden al reiniciar el servidor.</Alert>}
    </div>
  );
}
