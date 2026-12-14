import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BedDouble, Bus, CalendarDays, Check, ChevronRight, Clock, MapPin, Plane, Ship, TrainFront, Users, Utensils, X } from "lucide-react";
import { InquiryForm } from "@/components/forms/inquiry-form";
import { CompareToggle } from "@/components/trips/compare-controls";
import { AVAILABILITY_VARIANT, accommodationLabel, availabilityLabel, mealPlanLabel } from "@/components/trips/offer-facts";
import { PriceTag } from "@/components/trips/price-tag";
import { TripImage } from "@/components/trips/trip-image";
import { buttonVariants } from "@/components/ui/button";
import { Alert, Badge, Card, Skeleton } from "@/components/ui/misc";
import { getRepository, today } from "@/lib/data";
import {
  ACCOMMODATION_TYPES, GROUP_TYPES, INTERESTS, PRICING_SEASONS, SEASONS, TRANSPORT_TYPES, type TransportType,
} from "@/lib/domain/constants";
import type { TripDetail } from "@/lib/domain/types";
import { quoteTrip } from "@/lib/pricing/pricing";
import { formatDate, formatEUR } from "@/lib/utils";

type Params = Promise<{ slug: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const trip = await (await getRepository()).getPublishedTripBySlug(slug);
  if (!trip) return { title: "Oferta no encontrada" };
  return {
    title: trip.name,
    description: trip.short_description,
    openGraph: { title: trip.name, description: trip.short_description, images: trip.main_image ? [trip.main_image] : [] },
  };
}

export default function TripPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<TripSkeleton />}>
      <TripContent params={params} />
    </Suspense>
  );
}

const PENDING = "Pendiente de confirmar";
const TRANSPORT_ICONS: Record<TransportType, typeof Bus> = { bus: Bus, plane: Plane, train: TrainFront, ferry: Ship, other: Bus };

async function TripContent({ params }: { params: Params }) {
  const { slug } = await params;
  const repo = await getRepository();
  const trip = await repo.getPublishedTripBySlug(slug);
  if (!trip) notFound();
  const quote = quoteTrip(trip.pricing_rules, { today: await today() });
  const images = [trip.main_image, ...trip.gallery, ...trip.destination.images].filter((x, i, a): x is string => !!x && a.indexOf(x) === i).slice(0, 4);
  const included = trip.services.filter((s) => s.included);
  const excluded = trip.services.filter((s) => !s.included);

  return (
    <article className="container-page py-8">
      <nav aria-label="Ruta de navegación" className="mb-4 flex items-center gap-1 text-sm text-muted">
        <Link href="/viajes" className="hover:text-navy-900">Ofertas</Link>
        <ChevronRight className="size-3.5" aria-hidden />
        <span aria-current="page" className="truncate text-navy-900">{trip.name}</span>
      </nav>

      <Gallery images={images} trip={trip} />

      <div className="mt-8 grid gap-10 lg:grid-cols-[1fr_360px]">
        <div className="min-w-0 space-y-10">
          <header>
            <div className="mb-3 flex flex-wrap gap-2">
              {trip.data_status === "demo" && <Badge variant="demo">DEMO</Badge>}
              <Badge variant={AVAILABILITY_VARIANT[trip.availability_status]}>{availabilityLabel(trip)}</Badge>
              <Badge variant="accent">{trip.category.name}</Badge>
              {trip.interests.map((i) => <Badge key={i} variant="outline">{INTERESTS[i]}</Badge>)}
            </div>
            <h1 className="text-3xl font-extrabold sm:text-4xl">{trip.name}</h1>
            <p className="mt-2 flex items-center gap-1.5 text-muted"><MapPin className="size-4" aria-hidden />{trip.destination.city}, {trip.destination.country}</p>
            {trip.data_status === "demo" && (
              <Alert variant="warning" className="mt-5" title="Oferta de demostración">
                Esta oferta y su proveedor son ficticios: forman parte de los datos de prueba de TripClass. No es una oferta comercial real; precios, servicios y disponibilidad son ilustrativos.
              </Alert>
            )}
          </header>

          <dl className="grid grid-cols-2 gap-4 rounded-xl bg-surface p-5 sm:grid-cols-4">
            <Fact icon={Clock} label="Duración" value={`${trip.duration_days} días`} />
            <Fact icon={Users} label="Participantes" value={`${trip.min_participants} – ${trip.max_participants}`} />
            <Fact icon={CalendarDays} label="Temporadas" value={trip.seasons.length ? trip.seasons.map((s) => SEASONS[s]).join(", ") : "Consultar"} />
            <Fact icon={MapPin} label="Salidas desde" value={trip.departure_cities.length ? `${trip.departure_cities.slice(0, 3).join(", ")}${trip.departure_cities.length > 3 ? ` y ${trip.departure_cities.length - 3} más` : ""}` : "A convenir"} />
            <Fact icon={BedDouble} label="Alojamiento" value={accommodationLabel(trip) ?? "A confirmar"} />
            <Fact icon={Utensils} label="Régimen" value={mealPlanLabel(trip) ?? "A confirmar"} />
            <Fact icon={Bus} label="Transporte" value={trip.transports.length ? [...new Set(trip.transports.map((t) => TRANSPORT_TYPES[t.transport_type]))].join(" + ") : "No incluido"} />
            <Fact icon={Check} label="Disponibilidad" value={availabilityLabel(trip)} />
          </dl>

          <Section title="Descripción">
            <p className="leading-relaxed text-navy-800">{trip.description}</p>
            <p className="mt-4 text-sm text-muted">
              Recomendado para: <span className="font-medium text-navy-900">{trip.recommended_group_types.map((g) => GROUP_TYPES[g]).join(", ")}</span>
            </p>
          </Section>

          <Section title="Itinerario">
            {trip.itinerary.length ? (
              <ol className="relative space-y-6 border-l-2 border-navy-100 pl-6">
                {trip.itinerary.map((d) => (
                  <li key={d.day} className="relative">
                    <span className="absolute -left-[37px] flex size-6 items-center justify-center rounded-full bg-navy-900 text-xs font-bold text-white">{d.day}</span>
                    <h3 className="font-bold">Día {d.day} · {d.title}</h3>
                    {d.description && <p className="mt-1 text-sm leading-relaxed text-muted">{d.description}</p>}
                  </li>
                ))}
              </ol>
            ) : <p className="text-muted">{PENDING}</p>}
          </Section>

          <Section title="Actividades">
            {trip.activities.length ? (
              <ul className="grid gap-3 sm:grid-cols-2">
                {trip.activities.map((a) => (
                  <li key={a.id} className="rounded-lg border border-border p-4">
                    <p className="font-semibold text-navy-900">{a.name}</p>
                    {a.description && <p className="mt-1 text-sm text-muted">{a.description}</p>}
                  </li>
                ))}
              </ul>
            ) : <p className="text-muted">{PENDING}</p>}
          </Section>

          <div className="grid gap-6 sm:grid-cols-2">
            <Section title="Alojamiento">
              {trip.accommodations.length ? trip.accommodations.map((a) => (
                <div key={a.id} className="flex gap-3">
                  <BedDouble className="mt-0.5 size-5 shrink-0 text-accent-600" aria-hidden />
                  <div>
                    <p className="font-semibold text-navy-900">{a.name}</p>
                    <p className="text-sm text-muted">{ACCOMMODATION_TYPES[a.accommodation_type]}{a.capacity ? ` · hasta ${a.capacity} plazas` : ""}</p>
                    {a.features.length > 0 && <ul className="mt-2 space-y-1 text-sm text-navy-800">{a.features.map((f) => <li key={f}>· {f}</li>)}</ul>}
                  </div>
                </div>
              )) : <p className="text-muted">{PENDING}</p>}
            </Section>
            <Section title="Transporte">
              {trip.transports.length ? (
                <ul className="space-y-3">
                  {trip.transports.map((t) => {
                    const Icon = TRANSPORT_ICONS[t.transport_type];
                    return (
                      <li key={t.id} className="flex gap-3">
                        <Icon className="mt-0.5 size-5 shrink-0 text-accent-600" aria-hidden />
                        <div>
                          <p className="font-semibold text-navy-900">{TRANSPORT_TYPES[t.transport_type]}{t.origin || t.destination ? `: ${t.origin ?? "—"} → ${t.destination ?? "—"}` : ""}</p>
                          {t.details && <p className="text-sm text-muted">{t.details}</p>}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              ) : <p className="text-muted">{PENDING}</p>}
            </Section>
          </div>

          <div className="grid gap-6 sm:grid-cols-2">
            <Section title="Incluye">
              {included.length ? <ul className="space-y-2">{included.map((s) => <li key={s.id} className="flex gap-2 text-sm"><Check className="size-4 shrink-0 text-success" aria-hidden />{s.name}</li>)}</ul> : <p className="text-muted">{PENDING}</p>}
            </Section>
            <Section title="No incluye">
              {excluded.length ? <ul className="space-y-2">{excluded.map((s) => <li key={s.id} className="flex gap-2 text-sm"><X className="size-4 shrink-0 text-danger" aria-hidden />{s.name}</li>)}</ul> : <p className="text-muted">Consultar</p>}
            </Section>
          </div>

          <Section title="Tarifas y suplementos">
            {trip.pricing_rules.length ? (
              <>
                <div className="overflow-x-auto rounded-lg border border-border">
                  <table className="w-full text-left text-sm">
                    <caption className="sr-only">Precio final por persona según tamaño de grupo</caption>
                    <thead className="bg-surface text-navy-900">
                      <tr><th scope="col" className="px-4 py-3 font-semibold">Temporada</th><th scope="col" className="px-4 py-3 font-semibold">Participantes</th><th scope="col" className="px-4 py-3 font-semibold">Precio final/persona</th><th scope="col" className="px-4 py-3 font-semibold">Validez</th></tr>
                    </thead>
                    <tbody>
                      {trip.pricing_rules.map((r) => (
                        <tr key={r.id} className="border-t border-border">
                          <td className="px-4 py-3">{PRICING_SEASONS[r.season]}{r.conditions ? <span className="block text-xs text-muted">{r.conditions}</span> : null}</td>
                          <td className="px-4 py-3">{r.participant_min} – {r.participant_max}</td>
                          <td className="px-4 py-3 font-semibold text-navy-900">{formatEUR(r.price_per_person)}</td>
                          <td className="px-4 py-3 text-muted">{r.validity_start && r.validity_end ? `${formatDate(r.validity_start)} – ${formatDate(r.validity_end)}` : "Consultar"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Supplements trip={trip} />
                <p className="mt-3 text-xs text-muted">
                  Precios finales por persona con los gastos obligatorios incluidos, según la tarifa del proveedor
                  {trip.price_checked_at ? ` consultada el ${formatDate(trip.price_checked_at)}` : ""}. Sujetos a disponibilidad: se confirman en el presupuesto.
                </p>
              </>
            ) : <p className="text-muted">Tarifas pendientes de publicar. Solicita presupuesto para recibir una propuesta.</p>}
          </Section>

          <Section title="Condiciones">
            <p className="whitespace-pre-line text-sm leading-relaxed text-navy-800">{trip.conditions ?? PENDING}</p>
          </Section>

          <section id="solicitud" aria-labelledby="solicitud-title" className="scroll-mt-24 rounded-2xl border border-border p-6 sm:p-8">
            <h2 id="solicitud-title" className="text-2xl font-bold">Solicitar información o presupuesto</h2>
            <p className="mb-6 mt-1 text-muted">Cuéntanos sobre vuestro grupo y te enviaremos una propuesta confirmada.</p>
            <InquiryForm source="trip" tripId={trip.id} tripName={trip.name} />
          </section>
        </div>

        <aside className="lg:sticky lg:top-24 lg:self-start">
          <Card className="space-y-4 p-6">
            <PriceTag quote={quote} size="lg" />
            <a href="#solicitud" className={buttonVariants({ variant: "accent", size: "lg", className: "w-full" })}>Solicitar presupuesto</a>
            <CompareToggle item={{ id: trip.id, name: trip.name, slug: trip.slug }} className="w-full justify-center" />
            <ul className="space-y-2 border-t border-border pt-4 text-sm text-navy-800">
              <li className="flex justify-between"><span className="text-muted">Duración</span>{trip.duration_days} días</li>
              <li className="flex justify-between"><span className="text-muted">Grupo</span>{trip.min_participants}–{trip.max_participants} personas</li>
              <li className="flex justify-between"><span className="text-muted">Oferta</span>{trip.source_type === "own" ? "Paquete propio" : "Proveedor con acuerdo"}</li>
              {trip.external_ref && <li className="flex justify-between"><span className="text-muted">Referencia</span>{trip.external_ref}</li>}
              {trip.price_checked_at && <li className="flex justify-between"><span className="text-muted">Precio consultado</span>{formatDate(trip.price_checked_at)}</li>}
            </ul>
          </Card>
        </aside>
      </div>
    </article>
  );
}

function Gallery({ images, trip }: { images: string[]; trip: TripDetail }) {
  const alt = `${trip.destination.city}, ${trip.destination.country}`;
  if (images.length <= 1) {
    return <div className="relative aspect-[21/9] overflow-hidden rounded-2xl bg-navy-800"><TripImage src={images[0]} alt={alt} label={trip.destination.city} sizes="100vw" priority /></div>;
  }
  return (
    <div className="grid h-[260px] gap-2 overflow-hidden rounded-2xl sm:h-[420px] sm:grid-cols-4 sm:grid-rows-2">
      <div className="relative bg-navy-800 sm:col-span-3 sm:row-span-2"><TripImage src={images[0]} alt={alt} label={trip.destination.city} sizes="(min-width: 640px) 75vw, 100vw" priority /></div>
      {images.slice(1, 3).map((src, i) => (
        <div key={src} className={`relative hidden bg-navy-700 sm:block ${images.length === 2 ? "sm:row-span-2" : ""}`}><TripImage src={src} alt={`${alt} · imagen ${i + 2}`} sizes="25vw" /></div>
      ))}
    </div>
  );
}

function Supplements({ trip }: { trip: TripDetail }) {
  const all = new Map<string, { name: string; amount: number; per: string; optional: boolean; included_in_price?: boolean }>();
  for (const r of trip.pricing_rules) for (const s of r.supplements) all.set(`${s.name}-${s.amount}-${s.included_in_price ? 1 : 0}`, s);
  if (!all.size) return null;
  const items = [...all.values()];
  return (
    <ul className="mt-4 space-y-1 text-sm">
      {items.map((s) => (
        <li key={`${s.name}-${s.amount}-${s.included_in_price ? 1 : 0}`} className="flex justify-between gap-4 border-b border-dashed border-border py-1.5">
          <span>{s.name} <span className="text-muted">({s.included_in_price ? "obligatorio, ya incluido en el precio" : s.optional ? "opcional" : "obligatorio, por grupo"})</span></span>
          <span className="font-medium">{s.included_in_price ? "Incluido" : `${formatEUR(s.amount)} ${s.per === "person" ? "/persona" : "/grupo"}`}</span>
        </li>
      ))}
    </ul>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="mb-4 text-xl font-bold">{title}</h2>
      {children}
    </section>
  );
}

function Fact({ icon: Icon, label, value }: { icon: typeof Clock; label: string; value: string }) {
  return (
    <div>
      <dt className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-muted"><Icon className="size-3.5" aria-hidden />{label}</dt>
      <dd className="mt-1 text-sm font-semibold text-navy-900">{value}</dd>
    </div>
  );
}

function TripSkeleton() {
  return (
    <div className="container-page py-8" role="status" aria-label="Cargando oferta">
      <Skeleton className="h-[260px] rounded-2xl sm:h-[420px]" />
      <div className="mt-8 grid gap-10 lg:grid-cols-[1fr_360px]">
        <div className="space-y-4"><Skeleton className="h-10 w-2/3" /><Skeleton className="h-5 w-1/3" /><Skeleton className="h-28" /><Skeleton className="h-64" /></div>
        <Skeleton className="h-72" />
      </div>
    </div>
  );
}
