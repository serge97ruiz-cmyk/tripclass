import Link from "next/link";
import { Suspense } from "react";
import {
  Armchair, ArrowRight, BadgeCheck, Briefcase, Building2, GraduationCap, Handshake, HeartHandshake, Landmark, Scale, School,
  ShieldCheck, Sparkles, Tags, Trophy, Users, UsersRound,
} from "lucide-react";
import { CATEGORY_ICONS } from "@/components/layout/category-icon";
import { SearchPanel } from "@/components/search/search-panel";
import { TripImage } from "@/components/trips/trip-image";
import { buttonVariants } from "@/components/ui/button";
import { SectionHeading, Skeleton } from "@/components/ui/misc";
import { getRepository } from "@/lib/data";
import { HERO_IMAGE } from "@/lib/data/seed/catalog";
import { STEPS } from "@/components/marketing/steps";
import { GROUP_TYPES, GROUP_TYPE_DESCRIPTIONS, GROUP_TYPE_KEYS, INTERESTS, INTEREST_KEYS } from "@/lib/domain/constants";

export default function HomePage() {
  return (
    <>
      <Hero />
      <TrustStrip />
      <Audiences />
      <Categories />
      <section className="container-page mt-24" aria-labelledby="destinos">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <SectionHeading eyebrow="Inspiración" title={<span id="destinos">Destinos destacados</span>} description="Destinos con ofertas activas de nuestros proveedores, nacionales e internacionales." />
          <Link href="/viajes" className={buttonVariants({ variant: "outline" })}>Ver todo el catálogo <ArrowRight aria-hidden /></Link>
        </div>
        <Suspense fallback={<DestinationsSkeleton />}>
          <FeaturedDestinations />
        </Suspense>
      </section>
      <HowItWorks />
      <Advantages />
      <CallToAction />
    </>
  );
}

function Hero() {
  return (
    <section className="relative isolate overflow-hidden bg-navy-900 pb-16 sm:pb-20">
      <TripImage src={HERO_IMAGE} alt="Grupo de viajeros contemplando el paisaje" sizes="100vw" priority />
      <div className="absolute inset-0 bg-gradient-to-b from-navy-950/80 via-navy-950/65 to-navy-950/85" aria-hidden />
      <div className="container-page relative pt-12 sm:pt-16">
        <div className="mx-auto max-w-4xl text-center">
          <p className="mb-4 inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-sm font-medium text-white backdrop-blur">
            <Sparkles className="size-4 text-accent-100" aria-hidden /> Buscador inteligente de ofertas para grupos
          </p>
          <h1 className="text-4xl font-extrabold leading-[1.05] text-white sm:text-6xl">
            Tu grupo. Vuestro viaje. <span className="text-accent-100">Nuestra búsqueda.</span>
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-lg text-navy-100">
            Comparamos ofertas de agencias, mayoristas y operadores para colegios, asociaciones, clubes, empresas, familias y cualquier colectivo. Contadnos qué buscáis y os mostramos las que mejor encajan, con precio final.
          </p>
        </div>
        <div className="mx-auto mt-8 max-w-5xl">
          <SearchPanel />
        </div>
      </div>
    </section>
  );
}

function TrustStrip() {
  const items = [
    { icon: Handshake, text: "Ofertas de proveedores con acuerdo" },
    { icon: Tags, text: "Precio final con gastos obligatorios incluidos" },
    { icon: BadgeCheck, text: "Ordenadas por adecuación a vuestro grupo" },
    { icon: ShieldCheck, text: "Sin pagos online: presupuesto sin compromiso" },
  ];
  return (
    <section className="border-b border-border bg-white" aria-label="Garantías">
      <ul className="container-page grid gap-4 py-6 sm:grid-cols-2 lg:grid-cols-4">
        {items.map((it) => (
          <li key={it.text} className="flex items-center gap-3 text-sm font-medium text-navy-800">
            <it.icon className="size-5 shrink-0 text-accent-600" aria-hidden /> {it.text}
          </li>
        ))}
      </ul>
    </section>
  );
}

const AUDIENCE_ICONS = {
  school: School, university: GraduationCap, cultural: Landmark, sports: Trophy, corporate: Building2,
  professional: Briefcase, friends: Users, family: HeartHandshake, seniors: Armchair, other: UsersRound,
} as const;

function Audiences() {
  return (
    <section className="container-page mt-16" aria-labelledby="para-quien">
      <SectionHeading eyebrow="Para quién" title={<span id="para-quien">Ofertas pensadas para cada tipo de grupo</span>} />
      <ul className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
        {GROUP_TYPE_KEYS.map((k) => {
          const Icon = AUDIENCE_ICONS[k];
          return (
            <li key={k}>
              <Link href={`/resultados?group_type=${k}`} className="flex h-full flex-col gap-1 rounded-xl border border-border bg-white p-4 transition-colors hover:border-accent-500">
                <Icon className="mb-1 size-5 text-accent-600" aria-hidden />
                <span className="font-semibold text-navy-900">{GROUP_TYPES[k]}</span>
                <span className="text-xs text-muted">{GROUP_TYPE_DESCRIPTIONS[k]}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Categories() {
  return (
    <section className="container-page mt-24" aria-labelledby="categorias">
      <SectionHeading eyebrow="Categorías" title={<span id="categorias">¿Qué tipo de viaje buscáis?</span>} />
      <ul className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {INTEREST_KEYS.map((k) => {
          const Icon = CATEGORY_ICONS[k];
          return (
            <li key={k}>
              <Link href={`/viajes?category=${k}`} className="group flex items-center gap-3 rounded-xl bg-surface p-4 transition-colors hover:bg-navy-900">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-white text-navy-900">
                  <Icon className="size-5" aria-hidden />
                </span>
                <span className="text-sm font-semibold text-navy-900 group-hover:text-white">{INTERESTS[k]}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

async function FeaturedDestinations() {
  const repo = await getRepository();
  const trips = await repo.listPublishedTrips();
  const byDest = new Map<string, { city: string; country: string; image: string | null; count: number }>();
  for (const t of trips) {
    const d = byDest.get(t.destination_id) ?? { city: t.destination.city, country: t.destination.country, image: t.main_image ?? t.destination.images[0] ?? null, count: 0 };
    d.count++;
    byDest.set(t.destination_id, d);
  }
  const preferred = ["Roma", "París", "Sevilla", "Jaca", "Londres", "Palma"];
  const featured = [...byDest.values()].sort((a, b) => {
    const ia = preferred.indexOf(a.city);
    const ib = preferred.indexOf(b.city);
    return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib) || b.count - a.count;
  }).slice(0, 5);
  if (!featured.length) return <p className="mt-8 text-muted">Todavía no hay viajes publicados.</p>;
  return (
    <ul className="mt-8 grid auto-rows-[220px] gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {featured.map((d, i) => (
        <li key={d.city} className={i === 0 ? "sm:col-span-2 sm:row-span-2" : ""}>
          <Link href={`/viajes?q=${encodeURIComponent(d.city)}`} className="group relative block size-full overflow-hidden rounded-[var(--radius-card)] bg-navy-800">
            <TripImage src={d.image} alt={`${d.city}, ${d.country}`} sizes="(min-width: 1024px) 50vw, 100vw" className="transition-transform duration-500 group-hover:scale-[1.03]" />
            <div className="absolute inset-x-0 bottom-0 bg-navy-950/70 p-4 text-white">
              <p className="text-lg font-bold">{d.city}</p>
              <p className="text-sm text-navy-100">{d.country} · {d.count} viaje{d.count > 1 ? "s" : ""}</p>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function DestinationsSkeleton() {
  return (
    <div className="mt-8 grid auto-rows-[220px] gap-4 sm:grid-cols-2 lg:grid-cols-4" role="status" aria-label="Cargando destinos">
      <Skeleton className="sm:col-span-2 sm:row-span-2" />
      <Skeleton /><Skeleton /><Skeleton /><Skeleton />
    </div>
  );
}



function HowItWorks() {
  return (
    <section className="mt-24 bg-surface py-20" aria-labelledby="como-funciona">
      <div className="container-page">
        <SectionHeading eyebrow="Cómo funciona" title={<span id="como-funciona">Del «queremos viajar» al presupuesto, en cuatro pasos</span>} />
        <ol className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((s, i) => (
            <li key={s.title} className="rounded-[var(--radius-card)] bg-white p-6">
              <div className="flex items-center justify-between">
                <s.icon className="size-6 text-accent-600" aria-hidden />
                <span className="text-sm font-bold text-navy-300">0{i + 1}</span>
              </div>
              <h3 className="mt-4 font-bold">{s.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">{s.text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function Advantages() {
  const items = [
    { icon: Scale, title: "Varias ofertas, una búsqueda", text: "Reunimos ofertas de distintos proveedores y las comparamos con los mismos criterios." },
    { icon: Users, title: "Especialistas en grupos", text: "Tarifas por tamaño de grupo, alojamientos, transporte y actividades adaptados a cada colectivo." },
    { icon: Tags, title: "Precio final claro", text: "Mostramos el precio por persona con los gastos obligatorios incluidos y los suplementos aparte." },
    { icon: ShieldCheck, title: "Sin datos inventados", text: "Cada oferta indica su proveedor, su vigencia y cuándo se consultó el precio. Lo no confirmado se marca como tal." },
  ];
  return (
    <section className="container-page mt-24" aria-labelledby="ventajas">
      <SectionHeading eyebrow="Ventajas" title={<span id="ventajas">Por qué organizar vuestro viaje con TripClass</span>} />
      <ul className="mt-10 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
        {items.map((it) => (
          <li key={it.title}>
            <span className="flex size-11 items-center justify-center rounded-xl bg-navy-900 text-white"><it.icon className="size-5" aria-hidden /></span>
            <h3 className="mt-4 font-bold">{it.title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted">{it.text}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

function CallToAction() {
  return (
    <section className="container-page mt-24">
      <div className="flex flex-col items-start justify-between gap-6 rounded-2xl bg-navy-900 p-8 sm:p-12 lg:flex-row lg:items-center">
        <div>
          <h2 className="text-2xl font-bold text-white sm:text-3xl">¿Tenéis ya una idea de viaje?</h2>
          <p className="mt-2 max-w-xl text-navy-100">Pedid un presupuesto personalizado: confirmamos disponibilidad y precio con el proveedor y os respondemos en un máximo de 48 horas laborables.</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link href="/solicitar-presupuesto" className={buttonVariants({ variant: "accent", size: "lg" })}>Solicitar presupuesto</Link>
          <Link href="/viajes" className={buttonVariants({ variant: "inverse", size: "lg" })}>Explorar ofertas</Link>
        </div>
      </div>
    </section>
  );
}
