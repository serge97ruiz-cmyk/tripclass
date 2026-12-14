import Link from "next/link";
import { INTERESTS, INTEREST_KEYS } from "@/lib/domain/constants";
import { Logo } from "./logo";

export function SiteFooter() {
  return (
    <footer className="mt-24 bg-navy-950 text-navy-200">
      <div className="container-page grid gap-10 py-14 md:grid-cols-4">
        <div className="space-y-4 md:col-span-1">
          <Logo inverse />
          <p className="text-sm leading-relaxed">Tu grupo. Vuestro viaje. Nuestra búsqueda.</p>
          <p className="text-xs text-navy-300">
            Buscador de ofertas de viajes para grupos en España. Versión de demostración: los proveedores y las ofertas actuales son ficticios.
          </p>
        </div>
        <FooterCol title="Ofertas" links={INTEREST_KEYS.slice(0, 6).map((k) => ({ href: `/viajes?category=${k}`, label: INTERESTS[k] }))} />
        <FooterCol
          title="TripClass"
          links={[
            { href: "/como-funciona", label: "Cómo funciona" },
            { href: "/viajes", label: "Todas las ofertas" },
            { href: "/solicitar-presupuesto", label: "Solicitar presupuesto" },
            { href: "/contacto", label: "Contacto" },
          ]}
        />
        <FooterCol
          title="Legal"
          links={[
            { href: "/privacidad", label: "Privacidad" },
            { href: "/aviso-legal", label: "Aviso legal" },
          ]}
        />
      </div>
      <div className="border-t border-white/10">
        <p className="container-page py-6 text-xs text-navy-300">© TripClass. Precios orientativos sujetos a confirmación en presupuesto.</p>
      </div>
    </footer>
  );
}

function FooterCol({ title, links }: { title: string; links: Array<{ href: string; label: string }> }) {
  return (
    <div>
      <h2 className="mb-3 text-sm font-semibold text-white">{title}</h2>
      <ul className="space-y-2 text-sm">
        {links.map((l) => (
          <li key={l.href}>
            <Link href={l.href} className="hover:text-white">{l.label}</Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
