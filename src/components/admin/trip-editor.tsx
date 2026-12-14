"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { saveTripAction } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/form-controls";
import { Alert, Card } from "@/components/ui/misc";
import {
  ACCOMMODATION_LEVELS, ACCOMMODATION_LEVEL_KEYS, AVAILABILITY_STATUSES, AVAILABILITY_STATUS_KEYS, MEAL_PLANS, MEAL_PLAN_KEYS,
  ACCOMMODATION_TYPES, ACCOMMODATION_TYPE_KEYS, DATA_STATUSES, DATA_STATUS_KEYS, GROUP_TYPES, GROUP_TYPE_KEYS, INTERESTS,
  INTEREST_KEYS, PRICING_SEASONS, PRICING_SEASON_KEYS, PUBLICATION_STATUSES, PUBLICATION_STATUS_KEYS, SEASONS, SEASON_KEYS,
  SERVICE_TYPES, SERVICE_TYPE_KEYS, SOURCE_TYPES, SOURCE_TYPE_KEYS, TRANSPORT_TYPES, TRANSPORT_TYPE_KEYS,
} from "@/lib/domain/constants";
import type { Category, Destination, MarginSettings, Provider, Supplement, TripDetail } from "@/lib/domain/types";
import { priceRule } from "@/lib/pricing/margin";
import { cn, formatEUR, slugify } from "@/lib/utils";

/* Form model: mirrors tripInputSchema; numbers kept as strings while editing. */
interface Draft {
  id?: string;
  name: string; slug: string; short_description: string; description: string;
  destination_id: string; category_id: string; duration_days: string;
  interests: string[]; recommended_group_types: string[]; seasons: string[];
  min_participants: string; max_participants: string;
  departure_cities: string; main_image: string; gallery: string; tags: string; conditions: string;
  publication_status: string; data_status: string; source_type: string; provider_id: string;
  external_ref: string; meal_plan: string; accommodation_level: string; availability_status: string; available_places: string; price_checked_at: string;
  itinerary: Array<{ day: number; title: string; description: string }>;
  activities: Array<{ name: string; description: string; category: string }>;
  accommodations: Array<{ name: string; accommodation_type: string; capacity: string; features: string }>;
  transports: Array<{ transport_type: string; origin: string; destination: string; details: string }>;
  services: Array<{ name: string; description: string; service_type: string; included: boolean }>;
  pricing_rules: Array<{ season: string; participant_min: string; participant_max: string; cost_per_person: string; validity_start: string; validity_end: string; conditions: string; supplements: Array<{ name: string; amount: string; per: Supplement["per"]; optional: boolean }> }>;
}

const lines = (s: string) => s.split("\n").map((x) => x.trim()).filter(Boolean);
const csv = (s: string) => s.split(",").map((x) => x.trim()).filter(Boolean);

function toDraft(t: TripDetail | null, categories: Category[], destinations: Destination[]): Draft {
  if (!t) {
    return {
      name: "", slug: "", short_description: "", description: "", destination_id: destinations[0]?.id ?? "", category_id: categories[0]?.id ?? "",
      duration_days: "3", interests: [], recommended_group_types: [], seasons: [], min_participants: "15", max_participants: "50",
      departure_cities: "", main_image: "", gallery: "", tags: "", conditions: "", publication_status: "draft", data_status: "pending",
      source_type: "third_party", provider_id: "", external_ref: "", meal_plan: "", accommodation_level: "", availability_status: "available",
      available_places: "", price_checked_at: new Date().toISOString().slice(0, 10), itinerary: [{ day: 1, title: "", description: "" }], activities: [], accommodations: [], transports: [], services: [], pricing_rules: [],
    };
  }
  return {
    id: t.id, name: t.name, slug: t.slug, short_description: t.short_description, description: t.description,
    destination_id: t.destination_id, category_id: t.category_id, duration_days: String(t.duration_days),
    interests: t.interests, recommended_group_types: t.recommended_group_types, seasons: t.seasons,
    min_participants: String(t.min_participants), max_participants: String(t.max_participants),
    departure_cities: t.departure_cities.join(", "), main_image: t.main_image ?? "", gallery: t.gallery.join("\n"),
    tags: t.tags.join(", "), conditions: t.conditions ?? "", publication_status: t.publication_status, data_status: t.data_status,
    source_type: t.source_type, provider_id: t.provider_id ?? "", itinerary: t.itinerary,
    external_ref: t.external_ref ?? "", meal_plan: t.meal_plan ?? "", accommodation_level: t.accommodation_level ?? "",
    availability_status: t.availability_status, available_places: t.available_places?.toString() ?? "",
    price_checked_at: t.price_checked_at?.slice(0, 10) ?? "",
    activities: t.activities.map((a) => ({ name: a.name, description: a.description ?? "", category: a.category ?? "" })),
    accommodations: t.accommodations.map((a) => ({ name: a.name, accommodation_type: a.accommodation_type, capacity: a.capacity?.toString() ?? "", features: a.features.join(", ") })),
    transports: t.transports.map((x) => ({ transport_type: x.transport_type, origin: x.origin ?? "", destination: x.destination ?? "", details: x.details ?? "" })),
    services: t.services.map((s) => ({ name: s.name, description: s.description ?? "", service_type: s.service_type, included: s.included })),
    // The editor works with the provider's COST; final prices are derived on the server.
    pricing_rules: t.pricing_rules.map((r) => ({
      season: r.season, participant_min: String(r.participant_min), participant_max: String(r.participant_max),
      cost_per_person: String(r.cost?.cost_per_person ?? ""),
      validity_start: r.validity_start ?? "", validity_end: r.validity_end ?? "", conditions: r.conditions ?? "",
      supplements: (r.cost?.cost_supplements ?? []).map((s) => ({ name: s.name, per: s.per, optional: s.optional, amount: String(s.amount) })),
    })),
  };
}

function toPayload(d: Draft) {
  return {
    ...d,
    departure_cities: csv(d.departure_cities), gallery: lines(d.gallery), tags: csv(d.tags),
    provider_id: d.source_type === "own" ? null : d.provider_id || null,
    external_ref: d.external_ref.trim() || null, meal_plan: d.meal_plan || null, accommodation_level: d.accommodation_level || null,
    available_places: d.available_places === "" ? null : d.available_places, price_checked_at: d.price_checked_at || null,
    itinerary: d.itinerary.map((it, i) => ({ ...it, day: i + 1 })),
    accommodations: d.accommodations.map((a) => ({ ...a, features: csv(a.features) })),
    pricing_rules: d.pricing_rules.map((r) => ({ ...r, supplements: r.supplements.map((s) => ({ ...s, amount: Number(s.amount) })) })),
  };
}

export function TripEditor({ trip, categories, destinations, providers, margin, savedNotice = false }: {
  trip: TripDetail | null; categories: Category[]; destinations: Destination[]; providers: Provider[]; margin: MarginSettings; savedNotice?: boolean;
}) {
  const [d, setD] = useState<Draft>(() => toDraft(trip, categories, destinations));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<{ kind: "success" | "error"; text: string } | null>(savedNotice ? { kind: "success", text: "Oferta guardada" } : null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((p) => ({ ...p, [k]: v }));
  const err = (k: string) => errors[k];

  function submit(e: React.FormEvent) {
    e.preventDefault();
    start(async () => {
      const res = await saveTripAction(toPayload(d));
      if (res.status === "success") {
        setErrors({});
        setMessage({ kind: "success", text: res.message });
        // The editor remounts with fresh server data; ?guardado keeps the notice.
        if (res.data) router.replace(`/admin/viajes/${res.data.id}?guardado=1`);
        else router.refresh();
      } else if (res.status === "error") {
        setErrors(res.fieldErrors ?? {});
        setMessage({ kind: "error", text: res.message });
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    });
  }

  return (
    <form onSubmit={submit} className="space-y-6" noValidate>
      {message && <Alert variant={message.kind} title={message.text}>{message.kind === "error" && Object.keys(errors).length > 0 && <ul className="list-inside list-disc">{Object.entries(errors).slice(0, 8).map(([k, v]) => <li key={k}><code>{k}</code>: {v}</li>)}</ul>}</Alert>}

      <Section title="Información básica">
        <div className="grid gap-4 md:grid-cols-2">
          <Field id="name" label="Nombre" required error={err("name")}>
            <Input id="name" value={d.name} onChange={(e) => { const name = e.target.value; setD((p) => ({ ...p, name, slug: p.id || p.slug !== slugify(p.name) ? p.slug : slugify(name) })); }} />
          </Field>
          <Field id="slug" label="Slug (URL)" required error={err("slug")} hint="Minúsculas y guiones">
            <Input id="slug" value={d.slug} onChange={(e) => set("slug", e.target.value)} />
          </Field>
          <Field id="short" label="Descripción breve" required error={err("short_description")} className="md:col-span-2">
            <Input id="short" maxLength={280} value={d.short_description} onChange={(e) => set("short_description", e.target.value)} />
          </Field>
          <Field id="desc" label="Descripción" required error={err("description")} className="md:col-span-2">
            <Textarea id="desc" rows={5} value={d.description} onChange={(e) => set("description", e.target.value)} />
          </Field>
          <Field id="dest" label="Destino" required error={err("destination_id")}>
            <Select id="dest" value={d.destination_id} onChange={(e) => set("destination_id", e.target.value)}>
              {destinations.map((x) => <option key={x.id} value={x.id}>{x.city} ({x.country})</option>)}
            </Select>
          </Field>
          <Field id="cat" label="Categoría principal" required error={err("category_id")}>
            <Select id="cat" value={d.category_id} onChange={(e) => set("category_id", e.target.value)}>
              {categories.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </Select>
          </Field>
          <div className="grid grid-cols-3 gap-3 md:col-span-2">
            <Field id="days" label="Días" required error={err("duration_days")}><Input id="days" type="number" min={1} value={d.duration_days} onChange={(e) => set("duration_days", e.target.value)} /></Field>
            <Field id="minp" label="Mín. participantes" required error={err("min_participants")}><Input id="minp" type="number" min={1} value={d.min_participants} onChange={(e) => set("min_participants", e.target.value)} /></Field>
            <Field id="maxp" label="Máx. participantes" required error={err("max_participants")}><Input id="maxp" type="number" min={1} value={d.max_participants} onChange={(e) => set("max_participants", e.target.value)} /></Field>
          </div>
        </div>
      </Section>

      <Section title="Proveedor y oferta">
        <div className="grid gap-4 md:grid-cols-3">
          <Field id="src" label="Origen"><Select id="src" value={d.source_type} onChange={(e) => set("source_type", e.target.value)}>{SOURCE_TYPE_KEYS.map((k) => <option key={k} value={k}>{SOURCE_TYPES[k]}</option>)}</Select></Field>
          <Field id="prov" label="Proveedor" error={err("provider_id")} hint="Obligatorio en ofertas de terceros">
            <Select id="prov" value={d.provider_id} disabled={d.source_type === "own"} onChange={(e) => set("provider_id", e.target.value)}>
              <option value="">— Selecciona —</option>
              {providers.map((p) => <option key={p.id} value={p.id}>{p.name}{p.active ? "" : " (inactivo)"}</option>)}
            </Select>
          </Field>
          <Field id="ext" label="Referencia del proveedor" error={err("external_ref")}><Input id="ext" value={d.external_ref} onChange={(e) => set("external_ref", e.target.value)} /></Field>
          <Field id="checked" label="Precio consultado el" error={err("price_checked_at")} hint="Fecha de la última consulta al proveedor">
            <Input id="checked" type="date" value={d.price_checked_at} onChange={(e) => set("price_checked_at", e.target.value)} />
          </Field>
          <Field id="avail" label="Disponibilidad" error={err("availability_status")}>
            <Select id="avail" value={d.availability_status} onChange={(e) => set("availability_status", e.target.value)}>{AVAILABILITY_STATUS_KEYS.map((k) => <option key={k} value={k}>{AVAILABILITY_STATUSES[k]}</option>)}</Select>
          </Field>
          <Field id="places" label="Plazas disponibles" error={err("available_places")} hint="Vacío si el proveedor no lo indica">
            <Input id="places" type="number" min={0} value={d.available_places} onChange={(e) => set("available_places", e.target.value)} />
          </Field>
          <Field id="level" label="Nivel de alojamiento">
            <Select id="level" value={d.accommodation_level} onChange={(e) => set("accommodation_level", e.target.value)}><option value="">Sin indicar</option>{ACCOMMODATION_LEVEL_KEYS.map((k) => <option key={k} value={k}>{ACCOMMODATION_LEVELS[k]}</option>)}</Select>
          </Field>
          <Field id="meal" label="Régimen de comidas">
            <Select id="meal" value={d.meal_plan} onChange={(e) => set("meal_plan", e.target.value)}><option value="">Sin indicar</option>{MEAL_PLAN_KEYS.map((k) => <option key={k} value={k}>{MEAL_PLANS[k]}</option>)}</Select>
          </Field>
        </div>
      </Section>

      <Section title="Clasificación">
        <CheckGroup legend="Intereses secundarios" options={INTEREST_KEYS.map((k) => [k, INTERESTS[k]])} value={d.interests} onChange={(v) => set("interests", v)} />
        <CheckGroup legend="Tipos de grupo recomendados *" error={err("recommended_group_types")} options={GROUP_TYPE_KEYS.map((k) => [k, GROUP_TYPES[k]])} value={d.recommended_group_types} onChange={(v) => set("recommended_group_types", v)} />
        <CheckGroup legend="Temporadas en que opera" options={SEASON_KEYS.map((k) => [k, SEASONS[k]])} value={d.seasons} onChange={(v) => set("seasons", v)} />
        <div className="grid gap-4 md:grid-cols-2">
          <Field id="dep" label="Ciudades de salida" hint="Separadas por comas. Vacío = a convenir"><Input id="dep" value={d.departure_cities} onChange={(e) => set("departure_cities", e.target.value)} /></Field>
          <Field id="tags" label="Etiquetas" hint="Separadas por comas"><Input id="tags" value={d.tags} onChange={(e) => set("tags", e.target.value)} /></Field>
        </div>
      </Section>

      <Section title="Imágenes">
        <div className="grid gap-4 md:grid-cols-2">
          <Field id="img" label="Imagen principal (URL https)" error={err("main_image")}><Input id="img" value={d.main_image} onChange={(e) => set("main_image", e.target.value)} /></Field>
          <Field id="gal" label="Galería (una URL por línea)" error={Object.entries(errors).find(([k]) => k.startsWith("gallery"))?.[1]}><Textarea id="gal" rows={3} value={d.gallery} onChange={(e) => set("gallery", e.target.value)} /></Field>
        </div>
      </Section>

      <Section title="Itinerario">
        <ListEditor items={d.itinerary} onChange={(v) => set("itinerary", v)} empty={{ day: 0, title: "", description: "" }} addLabel="Añadir día"
          render={(it, i, up) => (
            <div className="grid gap-3 md:grid-cols-[80px_1fr_2fr]">
              <p className="pt-2 text-sm font-semibold text-navy-900">Día {i + 1}</p>
              <Input aria-label={`Título del día ${i + 1}`} placeholder="Título" value={it.title} onChange={(e) => up({ ...it, title: e.target.value })} aria-invalid={!!err(`itinerary.${i}.title`)} />
              <Input aria-label={`Descripción del día ${i + 1}`} placeholder="Descripción" value={it.description} onChange={(e) => up({ ...it, description: e.target.value })} />
            </div>
          )} />
      </Section>

      <Section title="Actividades">
        <ListEditor items={d.activities} onChange={(v) => set("activities", v)} empty={{ name: "", description: "", category: "" }} addLabel="Añadir actividad"
          render={(a, i, up) => (
            <div className="grid gap-3 md:grid-cols-[1fr_2fr_200px]">
              <Input aria-label="Nombre de la actividad" placeholder="Nombre" value={a.name} onChange={(e) => up({ ...a, name: e.target.value })} aria-invalid={!!err(`activities.${i}.name`)} />
              <Input aria-label="Descripción de la actividad" placeholder="Descripción" value={a.description} onChange={(e) => up({ ...a, description: e.target.value })} />
              <Select aria-label="Categoría de la actividad" value={a.category} onChange={(e) => up({ ...a, category: e.target.value })}>
                <option value="">Sin categoría</option>{INTEREST_KEYS.map((k) => <option key={k} value={k}>{INTERESTS[k]}</option>)}
              </Select>
            </div>
          )} />
      </Section>

      <Section title="Alojamiento">
        <ListEditor items={d.accommodations} onChange={(v) => set("accommodations", v)} empty={{ name: "", accommodation_type: "hotel", capacity: "", features: "" }} addLabel="Añadir alojamiento"
          render={(a, _i, up) => (
            <div className="grid gap-3 md:grid-cols-[2fr_160px_120px_2fr]">
              <Input aria-label="Nombre del alojamiento" placeholder="Nombre" value={a.name} onChange={(e) => up({ ...a, name: e.target.value })} />
              <Select aria-label="Tipo de alojamiento" value={a.accommodation_type} onChange={(e) => up({ ...a, accommodation_type: e.target.value })}>{ACCOMMODATION_TYPE_KEYS.map((k) => <option key={k} value={k}>{ACCOMMODATION_TYPES[k]}</option>)}</Select>
              <Input aria-label="Capacidad" type="number" placeholder="Plazas" value={a.capacity} onChange={(e) => up({ ...a, capacity: e.target.value })} />
              <Input aria-label="Características" placeholder="Características, separadas por comas" value={a.features} onChange={(e) => up({ ...a, features: e.target.value })} />
            </div>
          )} />
      </Section>

      <Section title="Transporte">
        <ListEditor items={d.transports} onChange={(v) => set("transports", v)} empty={{ transport_type: "bus", origin: "", destination: "", details: "" }} addLabel="Añadir transporte"
          render={(t, _i, up) => (
            <div className="grid gap-3 md:grid-cols-[140px_1fr_1fr_2fr]">
              <Select aria-label="Tipo de transporte" value={t.transport_type} onChange={(e) => up({ ...t, transport_type: e.target.value })}>{TRANSPORT_TYPE_KEYS.map((k) => <option key={k} value={k}>{TRANSPORT_TYPES[k]}</option>)}</Select>
              <Input aria-label="Origen" placeholder="Origen" value={t.origin} onChange={(e) => up({ ...t, origin: e.target.value })} />
              <Input aria-label="Destino" placeholder="Destino" value={t.destination} onChange={(e) => up({ ...t, destination: e.target.value })} />
              <Input aria-label="Detalles" placeholder="Detalles" value={t.details} onChange={(e) => up({ ...t, details: e.target.value })} />
            </div>
          )} />
      </Section>

      <Section title="Servicios">
        <ListEditor items={d.services} onChange={(v) => set("services", v)} empty={{ name: "", description: "", service_type: "other", included: true }} addLabel="Añadir servicio"
          render={(s, _i, up) => (
            <div className="grid items-center gap-3 md:grid-cols-[2fr_2fr_160px_120px]">
              <Input aria-label="Nombre del servicio" placeholder="Servicio" value={s.name} onChange={(e) => up({ ...s, name: e.target.value })} />
              <Input aria-label="Descripción del servicio" placeholder="Descripción (opcional)" value={s.description} onChange={(e) => up({ ...s, description: e.target.value })} />
              <Select aria-label="Tipo de servicio" value={s.service_type} onChange={(e) => up({ ...s, service_type: e.target.value })}>{SERVICE_TYPE_KEYS.map((k) => <option key={k} value={k}>{SERVICE_TYPES[k]}</option>)}</Select>
              <label className="flex items-center gap-2 text-sm"><Checkbox checked={s.included} onChange={(e) => up({ ...s, included: e.target.checked })} />Incluido</label>
            </div>
          )} />
      </Section>

      <Section title="Tarifas">
        <p className="-mt-2 mb-3 text-sm text-muted">
          Introduce el <strong>coste del proveedor</strong> (precio de origen) por persona y sus suplementos. El precio final se calcula en el servidor con el margen vigente
          ({margin.margin_percent} %, máximo {formatEUR(margin.margin_cap_per_person)} por persona); los suplementos obligatorios por persona se integran en el precio final. Sin tarifas, la oferta se muestra como «Consultar».
        </p>
        <ListEditor items={d.pricing_rules} onChange={(v) => set("pricing_rules", v)} addLabel="Añadir tarifa"
          empty={{ season: "all", participant_min: d.min_participants, participant_max: d.max_participants, cost_per_person: "", validity_start: "", validity_end: "", conditions: "", supplements: [] }}
          render={(r, i, up) => (
            <div className="space-y-3">
              <div className="grid gap-3 md:grid-cols-6">
                <Select aria-label="Temporada" value={r.season} onChange={(e) => up({ ...r, season: e.target.value })}>{PRICING_SEASON_KEYS.map((k) => <option key={k} value={k}>{PRICING_SEASONS[k]}</option>)}</Select>
                <Input aria-label="Participantes mínimo" type="number" placeholder="Mín." value={r.participant_min} onChange={(e) => up({ ...r, participant_min: e.target.value })} aria-invalid={!!err(`pricing_rules.${i}.participant_max`)} />
                <Input aria-label="Participantes máximo" type="number" placeholder="Máx." value={r.participant_max} onChange={(e) => up({ ...r, participant_max: e.target.value })} aria-invalid={!!err(`pricing_rules.${i}.participant_max`)} />
                <Input aria-label="Coste por persona (precio de origen)" type="number" placeholder="Coste €/pers." value={r.cost_per_person} onChange={(e) => up({ ...r, cost_per_person: e.target.value })} aria-invalid={!!err(`pricing_rules.${i}.cost_per_person`)} />
                <Input aria-label="Válida desde" type="date" value={r.validity_start} onChange={(e) => up({ ...r, validity_start: e.target.value })} />
                <Input aria-label="Válida hasta" type="date" value={r.validity_end} onChange={(e) => up({ ...r, validity_end: e.target.value })} aria-invalid={!!err(`pricing_rules.${i}.validity_end`)} />
              </div>
              <Input aria-label="Condiciones de la tarifa" placeholder="Condiciones (opcional)" value={r.conditions} onChange={(e) => up({ ...r, conditions: e.target.value })} />
              <PricePreview rule={r} margin={margin} />
              <div className="rounded-lg bg-surface p-3">
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Suplementos (importes de coste)</p>
                <ListEditor items={r.supplements} onChange={(v) => up({ ...r, supplements: v })} empty={{ name: "", amount: "", per: "person" as Supplement["per"], optional: true }} addLabel="Añadir suplemento" compact
                  render={(s, _j, ups) => (
                    <div className="grid items-center gap-2 md:grid-cols-[2fr_100px_140px_110px]">
                      <Input aria-label="Nombre del suplemento" placeholder="Nombre" value={s.name} onChange={(e) => ups({ ...s, name: e.target.value })} />
                      <Input aria-label="Importe" type="number" placeholder="€" value={s.amount} onChange={(e) => ups({ ...s, amount: e.target.value })} />
                      <Select aria-label="Se aplica por" value={s.per} onChange={(e) => ups({ ...s, per: e.target.value as Supplement["per"] })}><option value="person">Por persona</option><option value="group">Por grupo</option></Select>
                      <label className="flex items-center gap-2 text-sm"><Checkbox checked={s.optional} onChange={(e) => ups({ ...s, optional: e.target.checked })} />Opcional</label>
                    </div>
                  )} />
              </div>
            </div>
          )} />
      </Section>

      <Section title="Condiciones y publicación">
        <Field id="cond" label="Condiciones"><Textarea id="cond" rows={4} value={d.conditions} onChange={(e) => set("conditions", e.target.value)} /></Field>
        <div className="grid gap-4 md:grid-cols-2">
          <Field id="pub" label="Publicación"><Select id="pub" value={d.publication_status} onChange={(e) => set("publication_status", e.target.value)}>{PUBLICATION_STATUS_KEYS.map((k) => <option key={k} value={k}>{PUBLICATION_STATUSES[k]}</option>)}</Select></Field>
          <Field id="ds" label="Fiabilidad de datos" hint="DEMO nunca debe presentarse como oferta real"><Select id="ds" value={d.data_status} onChange={(e) => set("data_status", e.target.value)}>{DATA_STATUS_KEYS.map((k) => <option key={k} value={k}>{DATA_STATUSES[k]}</option>)}</Select></Field>
        </div>
      </Section>

      <div className="sticky bottom-0 -mx-4 flex justify-end gap-3 border-t border-border bg-surface/95 px-4 py-4 backdrop-blur sm:-mx-8 sm:px-8">
        <Button type="button" variant="outline" onClick={() => router.push("/admin/viajes")}>Volver</Button>
        <Button type="submit" disabled={pending}>{pending && <Loader2 className="animate-spin" aria-hidden />}Guardar oferta</Button>
      </div>
    </form>
  );
}

/** Live preview of the final price the customer will see (the server recomputes it on save). */
function PricePreview({ rule, margin }: { rule: Draft["pricing_rules"][number]; margin: MarginSettings }) {
  const cost = Number(rule.cost_per_person);
  if (rule.cost_per_person === "" || !Number.isFinite(cost) || cost < 0) return null;
  const supplements: Supplement[] = rule.supplements
    .filter((s) => s.name.trim() && s.amount !== "" && Number.isFinite(Number(s.amount)))
    .map((s) => ({ name: s.name, amount: Number(s.amount), per: s.per, optional: s.optional }));
  const priced = priceRule(cost, supplements, Math.max(1, Number(rule.participant_min) || 1), margin);
  return (
    <p className="rounded-md bg-accent-50 px-3 py-2 text-sm text-navy-900" aria-live="polite">
      Coste del paquete {formatEUR(priced.package_cost)} + margen {formatEUR(priced.margin)} = <strong>precio final {formatEUR(priced.price_per_person)}/persona</strong>
      {priced.supplements.some((s) => !s.included_in_price) && (
        <span className="block text-xs text-muted">
          Suplementos al cliente: {priced.supplements.filter((s) => !s.included_in_price).map((s) => `${s.name} ${formatEUR(s.amount)}${s.per === "group" ? "/grupo" : "/pers."}`).join(" · ")}
        </span>
      )}
    </p>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card className="space-y-4 p-5 sm:p-6">
      <h2 className="text-lg font-bold">{title}</h2>
      {children}
    </Card>
  );
}

function CheckGroup({ legend, options, value, onChange, error }: { legend: string; options: Array<[string, string]>; value: string[]; onChange: (v: string[]) => void; error?: string }) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-medium text-navy-900">{legend}</legend>
      <div className="flex flex-wrap gap-x-5 gap-y-2">
        {options.map(([k, label]) => (
          <label key={k} className="flex items-center gap-2 text-sm">
            <Checkbox checked={value.includes(k)} onChange={(e) => onChange(e.target.checked ? [...value, k] : value.filter((x) => x !== k))} />{label}
          </label>
        ))}
      </div>
      {error && <p role="alert" className="mt-1 text-xs font-medium text-danger">{error}</p>}
    </fieldset>
  );
}

function ListEditor<T>({ items, onChange, render, empty, addLabel, compact }: {
  items: T[]; onChange: (v: T[]) => void; render: (item: T, index: number, update: (v: T) => void) => React.ReactNode; empty: T; addLabel: string; compact?: boolean;
}) {
  return (
    <div className="space-y-2">
      {items.map((item, i) => (
        <div key={i} className={cn("flex items-start gap-2", !compact && "rounded-lg border border-border p-3")}>
          <div className="min-w-0 flex-1">{render(item, i, (v) => onChange(items.map((x, j) => (j === i ? v : x))))}</div>
          <button type="button" onClick={() => onChange(items.filter((_, j) => j !== i))} className="rounded-md p-2 text-muted hover:bg-red-50 hover:text-danger cursor-pointer" aria-label="Eliminar fila">
            <Trash2 className="size-4" aria-hidden />
          </button>
        </div>
      ))}
      <Button type="button" variant="outline" size="sm" onClick={() => onChange([...items, structuredClone(empty)])}><Plus aria-hidden />{addLabel}</Button>
    </div>
  );
}
