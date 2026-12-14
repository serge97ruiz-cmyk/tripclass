import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { SearchX } from "lucide-react";
import { AutoSubmitSelect } from "@/components/search/auto-submit-select";
import { TripCard, TripGridSkeleton } from "@/components/trips/trip-card";
import { Button, buttonVariants } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/form-controls";
import { Alert } from "@/components/ui/misc";
import { getRepository, today } from "@/lib/data";
import { GROUP_TYPES, GROUP_TYPE_KEYS, INTERESTS, INTEREST_KEYS, REGIONS, REGION_KEYS, SEASONS, SEASON_KEYS } from "@/lib/domain/constants";
import { SORT_KEYS, SORT_OPTIONS, catalogFiltersSchema, type CatalogFilters } from "@/lib/domain/schemas";
import { normalizeParams, type RawSearchParams } from "@/lib/search/params";
import { filterCatalog } from "@/lib/search/search-service";

export const metadata: Metadata = {
  title: "Ofertas de viajes para grupos",
  description: "Ofertas de viajes para grupos de distintos proveedores: cultura, naturaleza, idiomas, deporte, música y más.",
};

export default function CatalogPage({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  return (
    <div className="container-page py-10">
      <header className="mb-8">
        <h1 className="text-3xl font-bold sm:text-4xl">Todas las ofertas</h1>
        <p className="mt-2 text-muted">Filtra por destino, categoría, tipo de grupo o presupuesto. ¿Prefieres describir vuestro viaje? <Link href="/#contenido" className="font-medium text-accent-700 underline">Usa el buscador inteligente</Link>.</p>
      </header>
      <Suspense fallback={<div className="grid gap-8 lg:grid-cols-[280px_1fr]"><div className="hidden h-96 animate-pulse rounded-xl bg-surface lg:block" /><TripGridSkeleton /></div>}>
        <Catalog searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Catalog({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  const raw = normalizeParams(await searchParams, []);
  const parsed = catalogFiltersSchema.safeParse(raw);
  const filters: CatalogFilters = parsed.success ? parsed.data : catalogFiltersSchema.parse({});
  const repo = await getRepository();
  const results = filterCatalog(await repo.listPublishedTrips(), filters, await today());
  const active = Object.entries(filters).filter(([k, v]) => k !== "sort" && v !== undefined).length;

  return (
    <div className="grid gap-8 lg:grid-cols-[280px_1fr]">
      <aside aria-label="Filtros">
        <form method="get" className="space-y-4 rounded-xl border border-border p-5 lg:sticky lg:top-24">
          <h2 className="text-base font-bold">Filtrar</h2>
          <Field id="f-q" label="Buscar">
            <Input id="f-q" name="q" defaultValue={filters.q ?? ""} placeholder="Ciudad, país, tema…" maxLength={120} />
          </Field>
          <FilterSelect id="f-region" name="region" label="Destino" value={filters.region} options={REGION_KEYS.map((k) => [k, REGIONS[k]])} />
          <FilterSelect id="f-cat" name="category" label="Categoría" value={filters.category} options={INTEREST_KEYS.map((k) => [k, INTERESTS[k]])} />
          <FilterSelect id="f-group" name="group_type" label="Tipo de grupo" value={filters.group_type} options={GROUP_TYPE_KEYS.map((k) => [k, GROUP_TYPES[k]])} />
          <FilterSelect id="f-season" name="season" label="Temporada" value={filters.season} options={SEASON_KEYS.map((k) => [k, SEASONS[k]])} />
          <div className="grid grid-cols-2 gap-3">
            <Field id="f-days" label="Máx. días"><Input id="f-days" name="max_days" type="number" min={1} max={60} defaultValue={filters.max_days ?? ""} /></Field>
            <Field id="f-pax" label="Participantes"><Input id="f-pax" name="participants" type="number" min={1} max={2000} defaultValue={filters.participants ?? ""} /></Field>
          </div>
          <Field id="f-price" label="Precio máx. por persona (€)"><Input id="f-price" name="max_price" type="number" min={1} defaultValue={filters.max_price ?? ""} /></Field>
          <input type="hidden" name="sort" value={filters.sort} />
          <div className="flex gap-2 pt-1">
            <Button type="submit" className="flex-1">Aplicar</Button>
            {active > 0 && <Link href="/viajes" className={buttonVariants({ variant: "outline" })}>Limpiar</Link>}
          </div>
        </form>
      </aside>

      <section aria-labelledby="catalog-count">
        {!parsed.success && <Alert variant="warning" className="mb-4" title="Algunos filtros no eran válidos y se han ignorado." />}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <p id="catalog-count" className="text-sm text-muted" aria-live="polite">
            <span className="font-semibold text-navy-900">{results.length}</span> oferta{results.length === 1 ? "" : "s"}
          </p>
          <form method="get" className="flex items-center gap-2">
            {Object.entries(filters).map(([k, v]) => (k !== "sort" && v !== undefined ? <input key={k} type="hidden" name={k} value={String(v)} /> : null))}
            <label htmlFor="sort" className="text-sm text-muted">Ordenar</label>
            <AutoSubmitSelect id="sort" name="sort" defaultValue={filters.sort} className="w-56">
              {SORT_KEYS.map((k) => <option key={k} value={k}>{k === "relevance" ? "Destacados" : SORT_OPTIONS[k]}</option>)}
            </AutoSubmitSelect>
            <noscript><Button type="submit" size="sm" variant="outline">Ordenar</Button></noscript>
          </form>
        </div>
        {results.length ? (
          <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
            {results.map((r, i) => <TripCard key={r.trip.id} item={{ ...r, score: null }} priority={i < 3} />)}
          </div>
        ) : (
          <div className="flex flex-col items-center rounded-xl border border-dashed border-border px-6 py-16 text-center">
            <SearchX className="size-10 text-navy-300" aria-hidden />
            <h2 className="mt-4 text-lg font-bold">No hay ofertas con estos filtros</h2>
            <p className="mt-1 max-w-md text-sm text-muted">Prueba a quitar algún filtro o cuéntanos qué buscáis y te propondremos alternativas próximas.</p>
            <div className="mt-5 flex gap-2">
              <Link href="/viajes" className={buttonVariants({ variant: "outline" })}>Ver todos</Link>
              <Link href="/solicitar-presupuesto" className={buttonVariants({ variant: "accent" })}>Pedir propuesta a medida</Link>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

function FilterSelect({ id, name, label, value, options }: { id: string; name: string; label: string; value?: string; options: Array<[string, string]> }) {
  return (
    <Field id={id} label={label}>
      <Select id={id} name={name} defaultValue={value ?? ""}>
        <option value="">Todos</option>
        {options.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
      </Select>
    </Field>
  );
}
