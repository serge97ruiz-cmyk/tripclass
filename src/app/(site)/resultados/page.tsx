import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Info, MessageCircleQuestion, SearchX, Sparkles } from "lucide-react";
import { AutoSubmitSelect } from "@/components/search/auto-submit-select";
import { SearchPanel, StructuredFields } from "@/components/search/search-panel";
import { TripCard, TripGridSkeleton } from "@/components/trips/trip-card";
import { Button, buttonVariants } from "@/components/ui/button";
import { Alert, Badge } from "@/components/ui/misc";
import { interpretQuery, type Interpretation } from "@/lib/ai/interpret";
import { getRepository, today } from "@/lib/data";
import { ACCOMMODATION_LEVELS, GROUP_TYPES, INTERESTS, MEAL_PLANS, REGIONS, SEASONS, SPECIAL_NEEDS, TRANSPORT_TYPES } from "@/lib/domain/constants";
import { SORT_KEYS, SORT_OPTIONS, naturalQuerySchema, searchCriteriaSchema, type SearchCriteria, type SortOption } from "@/lib/domain/schemas";
import { criteriaToQuery, normalizeParams, type RawSearchParams } from "@/lib/search/params";
import { effectiveSeason, hasCriteria } from "@/lib/search/scoring";
import { rankTrips, summarizeCriteria } from "@/lib/search/search-service";
import { formatDate, formatEUR } from "@/lib/utils";

export const metadata: Metadata = { title: "Resultados de búsqueda", robots: { index: false } };

export default function ResultsPage({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  return (
    <div className="container-page py-10">
      <Suspense fallback={<ResultsSkeleton />}>
        <Results searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

function ResultsSkeleton() {
  return (
    <div role="status" aria-label="Buscando ofertas">
      <p className="mb-6 flex items-center gap-2 text-muted"><Sparkles className="size-4 animate-pulse text-accent-600" aria-hidden />Analizando vuestra búsqueda y comparando las ofertas de los proveedores…</p>
      <TripGridSkeleton />
    </div>
  );
}

/** Explicit structured params override what was interpreted from the text. */
function mergeCriteria(base: SearchCriteria, explicit: SearchCriteria, raw: Record<string, unknown>): SearchCriteria {
  const out: SearchCriteria = { ...base };
  for (const key of Object.keys(explicit) as Array<keyof SearchCriteria>) {
    if (!(key in raw)) continue;
    const v = explicit[key];
    if (Array.isArray(v) ? v.length : v !== undefined) (out as Record<string, unknown>)[key] = v;
  }
  return out;
}

async function Results({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  const raw = normalizeParams(await searchParams);
  const repo = await getRepository();
  const [trips, destinations, date] = await Promise.all([repo.listPublishedTrips(), repo.listDestinations(), today()]);

  const { q: rawQ, sort: rawSort, ...structured } = raw;
  const explicitParsed = searchCriteriaSchema.safeParse(structured);
  const explicit = explicitParsed.success ? explicitParsed.data : searchCriteriaSchema.parse({});
  const sort: SortOption = (SORT_KEYS as readonly string[]).includes(String(rawSort)) ? (rawSort as SortOption) : "relevance";

  let interpretation: Interpretation | null = null;
  let queryError: string | null = null;
  const q = typeof rawQ === "string" ? rawQ : undefined;
  if (q) {
    const parsedQ = naturalQuerySchema.safeParse(q);
    if (parsedQ.success) interpretation = await interpretQuery(parsedQ.data, {
      places: destinations.map((d) => ({ city: d.city, country: d.country, region: d.region, area: d.area })),
      today: date,
    });
    else queryError = parsedQ.error.issues[0]?.message ?? "Consulta no válida";
  }
  const criteria = interpretation ? mergeCriteria(interpretation.criteria, explicit, structured) : explicit;
  const ranked = rankTrips(trips, criteria, { today: date, sort });
  const summary = summarizeCriteria(criteria);
  const quoteHref = `/solicitar-presupuesto?${criteriaToQuery({
    group_type: criteria.group_type, participants: criteria.participants, origin: criteria.origin, budget_max: criteria.budget_max,
  })}${q ? `&comments=${encodeURIComponent(q.slice(0, 500))}` : ""}`;
  const total = ranked.exact.length;

  return (
    <>
      <header className="mb-6">
        <p className="text-sm font-semibold uppercase tracking-wider text-accent-600">Resultados</p>
        <h1 className="mt-1 text-2xl font-bold sm:text-3xl">{summary ? `Ofertas para: ${summary}` : "Todas las ofertas disponibles"}</h1>
        {q && <p className="mt-2 max-w-3xl text-sm italic text-muted">«{q}»</p>}
      </header>

      {queryError && <Alert variant="warning" className="mb-6" title={queryError} />}
      {!explicitParsed.success && <Alert variant="warning" className="mb-6" title="Algunos filtros no eran válidos y se han ignorado." />}

      {interpretation && <InterpretationBox interpretation={interpretation} criteria={criteria} />}
      {criteria.special_needs.length > 0 && (
        <Alert variant="info" className="mb-6" title="Necesidades especiales">
          Habéis indicado: {criteria.special_needs.map((n) => SPECIAL_NEEDS[n].toLowerCase()).join(", ")}. Lo confirmaremos con cada proveedor al preparar el presupuesto.
        </Alert>
      )}

      <details className="mb-8 rounded-xl border border-border" open={!q && !hasCriteria(criteria)}>
        <summary className="cursor-pointer px-5 py-4 font-semibold text-navy-900">Ajustar filtros de búsqueda</summary>
        <form action="/resultados" method="get" className="border-t border-border p-5">
          <StructuredFields idPrefix="refine" initial={criteria} />
          <div className="mt-4 flex justify-end gap-2">
            <Link href="/resultados" className={buttonVariants({ variant: "outline" })}>Limpiar</Link>
            <Button type="submit" variant="primary">Actualizar resultados</Button>
          </div>
        </form>
      </details>

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted" aria-live="polite">
          <span className="font-semibold text-navy-900">{total}</span> oferta{total === 1 ? "" : "s"} adecuada{total === 1 ? "" : "s"}, ordenada{total === 1 ? "" : "s"} por adecuación
          {ranked.alternatives.length > 0 && <> · {ranked.alternatives.length} alternativa{ranked.alternatives.length === 1 ? "" : "s"} próxima{ranked.alternatives.length === 1 ? "" : "s"}</>}
        </p>
        <form method="get" className="flex items-center gap-2">
          {Object.entries(raw).filter(([k]) => k !== "sort").flatMap(([k, v]) => (Array.isArray(v) ? v : [v]).map((x, i) => <input key={`${k}-${i}`} type="hidden" name={k} value={x} />))}
          <label htmlFor="results-sort" className="text-sm text-muted">Ordenar</label>
          <AutoSubmitSelect id="results-sort" name="sort" defaultValue={sort} className="w-60">
            {SORT_KEYS.map((k) => <option key={k} value={k}>{SORT_OPTIONS[k]}</option>)}
          </AutoSubmitSelect>
          <noscript><Button type="submit" size="sm" variant="outline">Ordenar</Button></noscript>
        </form>
      </div>

      {total > 0 ? (
        <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
          {ranked.exact.map((r, i) => <TripCard key={r.trip.id} item={r} showExplanation priority={i < 3} />)}
        </div>
      ) : (
        <div className="flex flex-col items-center rounded-xl border border-dashed border-border px-6 py-12 text-center">
          <SearchX className="size-10 text-navy-300" aria-hidden />
          <h2 className="mt-4 text-lg font-bold">No hemos encontrado ofertas que cumplan todos los criterios</h2>
          <p className="mt-1 max-w-lg text-sm text-muted">
            {ranked.alternatives.length ? "Debajo tienes las alternativas más próximas, con las diferencias respecto a lo que buscáis." : "Prueba a ampliar el presupuesto, la duración o el destino, o pídenos una propuesta a medida."}
          </p>
        </div>
      )}

      {ranked.alternatives.length > 0 && (
        <section className="mt-14" aria-labelledby="alternativas">
          <h2 id="alternativas" className="text-xl font-bold">Alternativas próximas</h2>
          <p className="mb-6 mt-1 text-sm text-muted">No cumplen todos vuestros criterios; abre «¿Por qué esta oferta?» para ver las diferencias.</p>
          <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
            {ranked.alternatives.map((r) => <TripCard key={r.trip.id} item={r} showExplanation />)}
          </div>
        </section>
      )}

      <div className="mt-14 flex flex-col items-start justify-between gap-4 rounded-2xl bg-surface p-6 sm:flex-row sm:items-center">
        <div>
          <p className="font-bold text-navy-900">¿No encontráis exactamente lo que buscáis?</p>
          <p className="text-sm text-muted">Enviadnos la solicitud y prepararemos una propuesta a medida con estos datos.</p>
        </div>
        <Link href={quoteHref} className={buttonVariants({ variant: "accent" })}>Solicitar presupuesto a medida</Link>
      </div>

      <section className="mt-14" aria-label="Nueva búsqueda">
        <h2 className="mb-4 text-lg font-bold">Hacer una nueva búsqueda</h2>
        <SearchPanel compact initialQuery={q} />
      </section>
    </>
  );
}

const MONTH_LABELS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

function InterpretationBox({ interpretation, criteria }: { interpretation: Interpretation; criteria: SearchCriteria }) {
  const chips: string[] = [];
  if (criteria.group_type) chips.push(GROUP_TYPES[criteria.group_type]);
  if (criteria.participants) chips.push(`${criteria.participants} participantes`);
  if (criteria.origin) chips.push(`Salida: ${criteria.origin}`);
  if (criteria.destination) chips.push(`Destino: ${criteria.destination}`);
  else if (criteria.destination_region) chips.push(`Destino: ${REGIONS[criteria.destination_region]}`);
  if (criteria.date_from) chips.push(criteria.date_to ? `Del ${formatDate(criteria.date_from)} al ${formatDate(criteria.date_to)}` : `Salida: ${formatDate(criteria.date_from)}`);
  else if (criteria.month) chips.push(`En ${MONTH_LABELS[criteria.month - 1]}`);
  if (criteria.duration_days) chips.push(`${criteria.duration_days} días`);
  const season = effectiveSeason(criteria);
  if (season && !criteria.month && !criteria.date_from) chips.push(SEASONS[season]);
  if (criteria.budget_max) chips.push(`Hasta ${formatEUR(criteria.budget_max)}/persona`);
  if (criteria.accommodation_level) chips.push(`Alojamiento: ${ACCOMMODATION_LEVELS[criteria.accommodation_level]}`);
  if (criteria.transport_mode) chips.push(`Transporte: ${TRANSPORT_TYPES[criteria.transport_mode]}`);
  if (criteria.meal_plan) chips.push(MEAL_PLANS[criteria.meal_plan]);
  if (criteria.activities) chips.push(`Actividades: ${criteria.activities}`);
  criteria.interests.forEach((i) => chips.push(INTERESTS[i]));
  if (criteria.keywords) chips.push(`«${criteria.keywords}»`);

  return (
    <section className="mb-6 rounded-xl border border-accent-100 bg-accent-50/60 p-5" aria-labelledby="interpretacion">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="interpretacion" className="flex items-center gap-2 text-base font-bold">
          <Sparkles className="size-4 text-accent-600" aria-hidden /> Esto es lo que hemos entendido
        </h2>
        <span className="text-xs text-muted">
          {interpretation.source === "openai" ? "Interpretado con IA" : "Interpretación automática"} · las ofertas y precios proceden siempre de los proveedores, nunca de la IA
        </span>
      </div>
      {chips.length ? (
        <ul className="mt-3 flex flex-wrap gap-2">{chips.map((c) => <li key={c}><Badge variant="accent" className="bg-white px-3 py-1 text-sm">{c}</Badge></li>)}</ul>
      ) : <p className="mt-2 text-sm text-muted">No hemos podido extraer criterios concretos; te mostramos todas las ofertas.</p>}
      {interpretation.warnings.map((w) => <p key={w} className="mt-3 flex items-center gap-1.5 text-xs text-warning"><Info className="size-3.5" aria-hidden />{w}</p>)}
      {interpretation.questions.length > 0 && (
        <div className="mt-4 border-t border-accent-100 pt-4">
          <p className="flex items-center gap-2 text-sm font-semibold text-navy-900"><MessageCircleQuestion className="size-4 text-accent-600" aria-hidden />Para afinar los resultados, nos ayudaría saber:</p>
          <ul className="mt-2 list-inside list-disc space-y-1 text-sm text-navy-800">{interpretation.questions.map((qq) => <li key={qq}>{qq}</li>)}</ul>
          <p className="mt-2 text-xs text-muted">Puedes completarlo en «Ajustar filtros de búsqueda».</p>
        </div>
      )}
    </section>
  );
}
