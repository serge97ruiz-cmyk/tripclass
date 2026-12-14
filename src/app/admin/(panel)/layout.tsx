import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CalendarClock, ExternalLink, History, Inbox, LayoutDashboard, LogOut, Map, Percent, Plane, Truck } from "lucide-react";
import { logoutAction } from "@/app/admin/actions";
import { Logo } from "@/components/layout/logo";
import { Badge, Skeleton } from "@/components/ui/misc";
import { requireAdmin } from "@/lib/auth/session";
import { dataMode } from "@/lib/data";

export const metadata: Metadata = { title: { default: "Administración", template: "%s · Admin TripClass" }, robots: { index: false, follow: false } };

const NAV = [
  { href: "/admin", label: "Resumen", icon: LayoutDashboard },
  { href: "/admin/viajes", label: "Ofertas", icon: Plane },
  { href: "/admin/proveedores", label: "Proveedores", icon: Truck },
  { href: "/admin/margenes", label: "Márgenes", icon: Percent },
  { href: "/admin/vigencias", label: "Vigencias", icon: CalendarClock },
  { href: "/admin/precios", label: "Historial de precios", icon: History },
  { href: "/admin/solicitudes", label: "Solicitudes", icon: Inbox },
  { href: "/admin/destinos", label: "Destinos", icon: Map },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-surface lg:grid lg:grid-cols-[240px_1fr]">
      <aside className="border-b border-border bg-white p-4 lg:sticky lg:top-0 lg:h-dvh lg:border-b-0 lg:border-r">
        <Logo />
        <nav aria-label="Administración" className="mt-6 flex gap-1 overflow-x-auto lg:flex-col">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className="flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium text-navy-800 hover:bg-surface">
              <n.icon className="size-4" aria-hidden />{n.label}
            </Link>
          ))}
          <Link href="/" className="flex items-center gap-2 rounded-md px-3 py-2 text-sm text-muted hover:bg-surface"><ExternalLink className="size-4" aria-hidden />Ver web</Link>
        </nav>
        <Suspense fallback={<Skeleton className="mt-6 h-16" />}>
          <UserBox />
        </Suspense>
      </aside>
      <main id="contenido" className="min-w-0 p-4 sm:p-8">
        <Suspense fallback={<Skeleton className="h-96" />}>
          <Gate>{children}</Gate>
        </Suspense>
      </main>
    </div>
  );
}

/** Server-side role check for the whole panel (pages and actions check again). */
async function Gate({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  return <>{children}</>;
}

async function UserBox() {
  const user = await requireAdmin();
  return (
    <div className="mt-6 rounded-lg bg-surface p-3 text-sm">
      <p className="truncate font-medium text-navy-900">{user.fullName ?? user.email}</p>
      <p className="truncate text-xs text-muted">{user.email}</p>
      <Badge variant={dataMode() === "demo" ? "demo" : "success"} className="mt-2">{dataMode() === "demo" ? "Datos en memoria (demo)" : "Supabase"}</Badge>
      <form action={logoutAction} className="mt-3">
        <button type="submit" className="flex items-center gap-1.5 text-xs font-medium text-navy-800 hover:underline cursor-pointer"><LogOut className="size-3.5" aria-hidden />Cerrar sesión</button>
      </form>
    </div>
  );
}
