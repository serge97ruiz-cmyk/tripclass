import Link from "next/link";
import { Menu } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Logo } from "./logo";

const NAV = [
  { href: "/viajes", label: "Ofertas" },
  { href: "/como-funciona", label: "Cómo funciona" },
  { href: "/contacto", label: "Contacto" },
];

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-white/95 backdrop-blur supports-[backdrop-filter]:bg-white/85">
      <div className="container-page flex h-16 items-center justify-between gap-6">
        <Logo />
        <nav aria-label="Principal" className="hidden items-center gap-1 md:flex">
          {NAV.map((item) => (
            <Link key={item.href} href={item.href} className="rounded-md px-3 py-2 text-sm font-medium text-navy-800 hover:bg-surface">
              {item.label}
            </Link>
          ))}
          <Link href="/solicitar-presupuesto" className={buttonVariants({ variant: "accent", size: "md", className: "ml-3" })}>
            Solicitar presupuesto
          </Link>
        </nav>
        {/* Mobile menu: <details> works without JavaScript. */}
        <details className="group relative md:hidden">
          <summary className="flex size-10 cursor-pointer list-none items-center justify-center rounded-md hover:bg-surface [&::-webkit-details-marker]:hidden" aria-label="Abrir menú">
            <Menu className="size-5 text-navy-900" aria-hidden />
          </summary>
          <nav aria-label="Principal móvil" className="absolute right-0 top-12 w-64 rounded-xl border border-border bg-white p-2 shadow-lg">
            {NAV.map((item) => (
              <Link key={item.href} href={item.href} className="block rounded-md px-3 py-2.5 text-sm font-medium text-navy-800 hover:bg-surface">
                {item.label}
              </Link>
            ))}
            <Link href="/solicitar-presupuesto" className={buttonVariants({ variant: "accent", className: "mt-2 w-full" })}>
              Solicitar presupuesto
            </Link>
          </nav>
        </details>
      </div>
    </header>
  );
}
