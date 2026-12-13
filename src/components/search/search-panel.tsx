"use client";

import { SlidersHorizontal, Sparkles } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form-controls";
import {
  GROUP_TYPES, GROUP_TYPE_KEYS, INTERESTS, INTEREST_KEYS, REGIONS, REGION_KEYS, SEASONS, SEASON_KEYS,
  SPANISH_CITIES, SPECIAL_NEEDS, SPECIAL_NEED_KEYS,
} from "@/lib/domain/constants";
import type { SearchCriteria } from "@/lib/domain/schemas";
import { cn } from "@/lib/utils";

const EXAMPLES = [
  "Somos 50 alumnos de Bachillerato de Soria. Queremos viajar cinco días por Europa en primavera, combinando cultura y ocio, con un presupuesto máximo de 650 euros por persona.",
  "Empresa de Madrid con 35 empleados. Buscamos un incentivo de 3 días con gastronomía y team building en otoño, unos 500 € por persona.",
  "Club de montaña de 25 socios, fin de semana de aventura y naturaleza en el norte de España.",
];

type Mode = "natural" | "structured";

/**
 * Main search. Both modes are plain GET forms to /resultados, so they work
 * without JavaScript; the tabs only toggle which form is visible.
 */
export function SearchPanel({ defaultMode = "natural", initial, initialQuery, compact = false }: {
  defaultMode?: Mode;
  initial?: Partial<SearchCriteria>;
  initialQuery?: string;
  compact?: boolean;
}) {
  const [mode, setMode] = useState<Mode>(defaultMode);
  const [query, setQuery] = useState(initialQuery ?? "");
  const id = useId();

  return (
    <div className={cn("rounded-2xl border border-border bg-white shadow-[0_20px_60px_rgba(6,23,48,0.18)]", compact ? "p-4" : "p-5 sm:p-7")}>
      <div role="tablist" aria-label="Tipo de búsqueda" className="mb-5 inline-flex rounded-xl bg-surface p-1">
        <TabButton id={`${id}-nl`} active={mode === "natural"} onClick={() => setMode("natural")} icon={<Sparkles className="size-4" aria-hidden />}>
          Cuéntanos vuestro viaje
        </TabButton>
        <TabButton id={`${id}-st`} active={mode === "structured"} onClick={() => setMode("structured")} icon={<SlidersHorizontal className="size-4" aria-hidden />}>
          Búsqueda por filtros
        </TabButton>
      </div>

      <form action="/resultados" method="get" role="tabpanel" aria-labelledby={`${id}-nl`} hidden={mode !== "natural"}>
        <label htmlFor={`${id}-q`} className="text-lg font-bold text-navy-900">Cuéntanos qué viaje estáis buscando</label>
        <p className="mt-1 text-sm text-muted">Describe vuestro grupo, fechas, destino y presupuesto. Buscaremos en nuestro catálogo real.</p>
        <Textarea
          id={`${id}-q`}
          name="q"
          required
          minLength={8}
          maxLength={1000}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Ej.: Somos 40 alumnos de 4.º de ESO de Valladolid, queremos 4 días de naturaleza en primavera por menos de 400 € por persona…"
          className="mt-3 min-h-28 text-base"
        />
        <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-2" aria-label="Ejemplos">
            {EXAMPLES.map((ex, i) => (
              <button key={i} type="button" onClick={() => setQuery(ex)} className="rounded-full border border-border px-3 py-1 text-xs text-navy-800 hover:border-accent-500 hover:text-accent-700 cursor-pointer">
                {["Instituto a Europa", "Incentivo de empresa", "Club de montaña"][i]}
              </button>
            ))}
          </div>
          <Button type="submit" variant="accent" size="lg" className="shrink-0">
            <Sparkles aria-hidden /> Buscar viajes
          </Button>
        </div>
      </form>

      <form action="/resultados" method="get" role="tabpanel" aria-labelledby={`${id}-st`} hidden={mode !== "structured"}>
        <StructuredFields initial={initial} idPrefix={id} />
        <div className="mt-5 flex justify-end">
          <Button type="submit" variant="accent" size="lg">Buscar viajes</Button>
        </div>
      </form>
    </div>
  );
}

function TabButton({ id, active, onClick, icon, children }: { id: string; active: boolean; onClick: () => void; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <button
      id={id}
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={cn("inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold transition-colors sm:px-4 cursor-pointer", active ? "bg-white text-navy-900 shadow-sm" : "text-muted hover:text-navy-900")}
    >
      {icon}
      {children}
    </button>
  );
}

/** Structured search fields (also reused by the results page refine form). */
export function StructuredFields({ initial = {}, idPrefix }: { initial?: Partial<SearchCriteria>; idPrefix: string }) {
  const f = (n: string) => `${idPrefix}-${n}`;
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Field id={f("group")} label="Tipo de grupo">
        <Select id={f("group")} name="group_type" defaultValue={initial.group_type ?? ""}>
          <option value="">Cualquiera</option>
          {GROUP_TYPE_KEYS.map((k) => <option key={k} value={k}>{GROUP_TYPES[k]}</option>)}
        </Select>
      </Field>
      <Field id={f("pax")} label="Participantes">
        <Input id={f("pax")} name="participants" type="number" inputMode="numeric" min={1} max={2000} defaultValue={initial.participants ?? ""} placeholder="Ej.: 45" />
      </Field>
      <Field id={f("origin")} label="Ciudad de salida">
        <Input id={f("origin")} name="origin" list={f("cities")} maxLength={80} defaultValue={initial.origin ?? ""} placeholder="Ej.: Soria" autoComplete="address-level2" />
        <datalist id={f("cities")}>{SPANISH_CITIES.map((c) => <option key={c} value={c} />)}</datalist>
      </Field>
      <Field id={f("region")} label="Destino preferido">
        <Select id={f("region")} name="destination_region" defaultValue={initial.destination_region ?? ""}>
          <option value="">Cualquier destino</option>
          {REGION_KEYS.map((k) => <option key={k} value={k}>{REGIONS[k]}</option>)}
        </Select>
      </Field>
      <Field id={f("season")} label="Temporada">
        <Select id={f("season")} name="season" defaultValue={initial.season ?? ""}>
          <option value="">Indiferente</option>
          {SEASON_KEYS.map((k) => <option key={k} value={k}>{SEASONS[k]}</option>)}
        </Select>
      </Field>
      <Field id={f("days")} label="Duración (días)">
        <Input id={f("days")} name="duration_days" type="number" inputMode="numeric" min={1} max={60} defaultValue={initial.duration_days ?? ""} placeholder="Ej.: 5" />
      </Field>
      <Field id={f("budget")} label="Presupuesto máx. por persona (€)">
        <Input id={f("budget")} name="budget_max" type="number" inputMode="numeric" min={1} max={100000} defaultValue={initial.budget_max ?? ""} placeholder="Ej.: 650" />
      </Field>
      <Field id={f("needs")} label="Necesidades especiales">
        <Select id={f("needs")} name="special_needs" defaultValue={initial.special_needs?.[0] ?? ""}>
          <option value="">Ninguna</option>
          {SPECIAL_NEED_KEYS.map((k) => <option key={k} value={k}>{SPECIAL_NEEDS[k]}</option>)}
        </Select>
      </Field>
      <fieldset className="sm:col-span-2 lg:col-span-4">
        <legend className="mb-2 text-sm font-medium text-navy-900">Preferencias de viaje</legend>
        <div className="flex flex-wrap gap-2">
          {INTEREST_KEYS.map((k) => (
            <label key={k} className="cursor-pointer">
              <input type="checkbox" name="interests" value={k} defaultChecked={initial.interests?.includes(k)} className="peer sr-only" />
              <span className="inline-flex rounded-full border border-border px-3 py-1.5 text-sm text-navy-800 transition-colors peer-checked:border-accent-500 peer-checked:bg-accent-50 peer-checked:text-accent-700 peer-focus-visible:ring-2 peer-focus-visible:ring-accent-500 hover:bg-surface">
                {INTERESTS[k]}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <Field id={f("obs")} label="Observaciones" className="sm:col-span-2 lg:col-span-4" hint="Palabras clave o detalles: «museos», «parque temático», «inglés»…">
        <Input id={f("obs")} name="keywords" maxLength={300} defaultValue={initial.keywords ?? ""} aria-describedby={`${f("obs")}-hint`} />
      </Field>
    </div>
  );
}
