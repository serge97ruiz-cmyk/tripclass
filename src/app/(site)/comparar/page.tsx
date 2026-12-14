import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Check, X } from "lucide-react";
import { accommodationLabel, availabilityLabel, mealPlanLabel } from "@/components/trips/offer-facts";
import { PriceTag } from "@/components/trips/price-tag";
import { TripImage } from "@/components/trips/trip-image";
import { buttonVariants } from "@/components/ui/button";
import { Badge, Skeleton } from "@/components/ui/misc";
import { getRepository, today } from "@/lib/data";
import { ACCOMMODATION_TYPES, GROUP_TYPES, INTERESTS, SEASONS, TRANSPORT_TYPES } from "@/lib/domain/constants";
import type { TripDetail } from "@/lib/domain/types";
import { quoteTrip } from "@/lib/pricing/pricing";
import type { RawSearchParams } from "@/lib/search/params";
import { formatDate } from "@/lib/utils";

export const metadata: Metadata = { title: "Comparar ofertas", robots: { index: false } };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function ComparePage({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  return (
    <div className="container-page py-10">
      <h1 className="text-3xl font-bold">Comparar ofertas</h1>
      <p className="mt-2 text-muted">Hasta tres ofertas lado a lado. Precios finales por persona con gastos obligatorios incluidos, sujetos a confirmación de disponibilidad.</p>
      <Suspense fallback={<Skeleton className="mt-8 h-96" />}>
        <Comparison searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Comparison({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  const raw = (await searchParams).ids;
  const ids = (Array.isArray(raw) ? raw.join(",") : (raw ?? "")).split(",").filter((id) => UUID.test(id)).slice(0, 3);
  const repo = await getRepository();
  const trips = await repo.getPublishedTripsByIds(ids);
  const date = await today();
  if (trips.length < 2) {
    return (
      <div className="mt-8 rounded-xl border border-dashed border-border p-10 text-center">
        <p className="font-semibold text-navy-900">Selecciona al menos dos ofertas para compararlas.</p>
        <p className="mt-1 text-sm text-muted">Usa el botón «Comparar» en las tarjetas del catálogo o de los resultados.</p>
        <Link href="/viajes" className={buttonVariants({ variant: "primary", className: "mt-5" })}>Ir al catálogo</Link>
      </div>
    );
  }
  const rows: Array<[string, (t: TripDetail) => React.ReactNode]> = [
    ["Precio final", (t) => <PriceTag quote={quoteTrip(t.pricing_rules, { today: date })} />],
    ["Disponibilidad", (t) => availabilityLabel(t)],
    ["Destino", (t) => `${t.destination.city}, ${t.destination.country}`],
    ["Duración", (t) => `${t.duration_days} días`],
    ["Participantes", (t) => `${t.min_participants} – ${t.max_participants}`],
    ["Tipo de experiencia", (t) => [t.category.slug, ...t.interests].map((i) => INTERESTS[i]).join(", ")],
    ["Recomendado para", (t) => t.recommended_group_types.map((g) => GROUP_TYPES[g]).join(", ")],
    ["Temporadas", (t) => (t.seasons.length ? t.seasons.map((s) => SEASONS[s]).join(", ") : "Consultar")],
    ["Alojamiento", (t) => t.accommodations.map((a) => `${a.name} (${ACCOMMODATION_TYPES[a.accommodation_type]})`).join("; ") || accommodationLabel(t) || "Pendiente de confirmar"],
    ["Régimen", (t) => mealPlanLabel(t) ?? "Pendiente de confirmar"],
    ["Transporte", (t) => [...new Set(t.transports.map((x) => TRANSPORT_TYPES[x.transport_type]))].join(", ") || "Pendiente de confirmar"],
    ["Actividades", (t) => (t.activities.length ? t.activities.map((a) => a.name).join(", ") : "Según programa")],
    ["Incluye", (t) => <ServiceList items={t.services.filter((s) => s.included).map((s) => s.name)} ok />],
    ["No incluye", (t) => <ServiceList items={t.services.filter((s) => !s.included).map((s) => s.name)} ok={false} />],
    ["Precio consultado", (t) => (t.price_checked_at ? formatDate(t.price_checked_at) : "Pendiente")],
  ];
  return (
    <div className="mt-8 overflow-x-auto">
      <table className="w-full min-w-[720px] table-fixed border-separate border-spacing-0 text-sm">
        <caption className="sr-only">Comparación de ofertas</caption>
        <thead>
          <tr>
            <th scope="col" className="w-44 p-3 text-left align-bottom text-muted"><span className="sr-only">Característica</span></th>
            {trips.map((t) => (
              <th key={t.id} scope="col" className="p-3 text-left align-top font-normal">
                <div className="relative aspect-[16/10] overflow-hidden rounded-lg bg-navy-800"><TripImage src={t.main_image} alt={t.destination.city} label={t.destination.city} sizes="33vw" /></div>
                {t.data_status === "demo" && <Badge variant="demo" className="mt-3">DEMO</Badge>}
                <p className="mt-2 text-base font-bold text-navy-900">{t.name}</p>
                <Link href={`/viajes/${t.slug}`} className="mt-1 inline-block text-sm font-medium text-accent-700 underline">Ver ficha</Link>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(([label, render]) => (
            <tr key={label}>
              <th scope="row" className="border-t border-border p-3 text-left align-top font-semibold text-navy-900">{label}</th>
              {trips.map((t) => <td key={t.id} className="border-t border-border p-3 align-top text-navy-800">{render(t)}</td>)}
            </tr>
          ))}
          <tr>
            <td />
            {trips.map((t) => (
              <td key={t.id} className="p-3"><Link href={`/viajes/${t.slug}#solicitud`} className={buttonVariants({ variant: "accent", size: "sm" })}>Solicitar presupuesto</Link></td>
            ))}
          </tr>
        </tbody>
      </table>
    </div>
  );
}

function ServiceList({ items, ok }: { items: string[]; ok: boolean }) {
  if (!items.length) return <span className="text-muted">Consultar</span>;
  const Icon = ok ? Check : X;
  return <ul className="space-y-1">{items.map((i) => <li key={i} className="flex gap-1.5"><Icon className={`mt-0.5 size-3.5 shrink-0 ${ok ? "text-success" : "text-danger"}`} aria-hidden />{i}</li>)}</ul>;
}
