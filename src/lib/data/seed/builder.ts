import type {
  AccommodationLevel, AccommodationType, AvailabilityStatus, GroupType, Interest, MealPlan, Season, ServiceType, TransportType,
} from "@/lib/domain/constants";
import type { PriceHistoryEntry, PricingRule, Supplement, TripDetail } from "@/lib/domain/types";
import { DEFAULT_MARGIN, priceRule } from "@/lib/pricing/margin";
import { CATEGORIES, DESTINATIONS, categoryId, destinationId, destinationImages } from "./catalog";
import { demoId } from "./ids";
import { providerId, type ProviderKey } from "./providers";

export interface TripSeed {
  slug: string;
  name: string;
  dest: string;
  category: Interest;
  interests?: Interest[];
  groups: GroupType[];
  min: number;
  max: number;
  days: number;
  seasons: Season[];
  departures: string[];
  short: string;
  description: string;
  itinerary: Array<[title: string, description: string]>;
  activities: Array<[name: string, description: string, category?: Interest]>;
  accommodation: { name: string; type: AccommodationType; capacity?: number; features: string[] };
  transports: Array<[type: TransportType, origin: string | null, destination: string | null, details: string]>;
  included: string[];
  excluded: string[];
  /** Provider COST per person for the larger group tier. null = "a consultar". */
  price: number | null;
  /** Demo provider; defaults by region/category (see defaultProvider). */
  provider?: ProviderKey;
  meal?: MealPlan;
  level?: AccommodationLevel;
  availability?: AvailabilityStatus;
  places?: number;
  peak?: { season: Season; delta: number };
  supplements?: Supplement[];
  tags: string[];
  conditions?: string;
  gallery?: string[];
}

export const DEMO_TIMESTAMP = "2026-12-01T10:00:00.000Z";
/** Earlier price check used to illustrate the price history. */
export const DEMO_PREVIOUS_CHECK = "2026-10-15T09:00:00.000Z";
export const DEMO_VALIDITY = { start: "2026-09-01", end: "2027-08-31" } as const;

const DEFAULT_CONDITIONS =
  "DATOS DE DEMOSTRACIÓN. Precios orientativos por persona, sujetos a disponibilidad y a confirmación en el presupuesto definitivo. Gratuidades para docentes o responsables, cancelación y forma de pago: pendientes de confirmar.";

function serviceType(name: string): ServiceType {
  const n = name.toLowerCase();
  if (n.includes("seguro")) return "insurance";
  if (/(gu[ií]a|monitor|coordinador|profesor)/.test(n)) return "guide";
  if (/(pensi[oó]n|comida|desayuno|cena|almuerzo|picnic|men[uú])/.test(n)) return "meals";
  if (/(entrada|forfait|ticket|pase)/.test(n)) return "tickets";
  if (/(asistencia|tel[eé]fono|24)/.test(n)) return "coordination";
  return "other";
}

function mealPlan(seed: TripSeed): MealPlan | null {
  if (seed.meal) return seed.meal;
  const f = seed.accommodation.features.join(" ").toLowerCase();
  if (f.includes("todo incluido")) return "all_inclusive";
  if (f.includes("pensión completa")) return "full_board";
  if (f.includes("media pensión")) return "half_board";
  if (f.includes("desayuno")) return "breakfast";
  if (f.includes("solo alojamiento")) return "room_only";
  return null;
}

function accommodationLevel(seed: TripSeed): AccommodationLevel | null {
  if (seed.level) return seed.level;
  const n = seed.accommodation.name;
  if (/[45]\*|lujo|boutique/i.test(n)) return "high";
  if (/3\*/.test(n)) return "mid";
  if (["hostel", "camp", "residence"].includes(seed.accommodation.type)) return "basic";
  return null;
}

function defaultProvider(seed: TripSeed, region: string): ProviderKey {
  if (seed.provider) return seed.provider;
  if (seed.category === "languages") return "idiomas";
  if (seed.category === "adventure" || seed.category === "sport") return "aventura";
  if (seed.category === "music") return "actividades";
  if (seed.category === "beach") return "hoteles";
  if (region !== "spain") return "europa";
  return seed.groups.includes("corporate") ? "agencia" : "peninsular";
}

function pricingRules(seed: TripSeed, tripId: string): PricingRule[] {
  if (seed.price === null) return [];
  const mid = Math.floor((seed.min + seed.max) / 2);
  const tiers: Array<[number, number, number]> =
    seed.max - seed.min < 6
      ? [[seed.min, seed.max, 1]]
      : [
          [seed.min, mid, 1.08],
          [mid + 1, seed.max, 1],
        ];
  const supplements: Supplement[] = seed.supplements ?? [
    { name: "Habitación individual (responsables)", amount: Math.round(18 * seed.days), per: "person", optional: true },
  ];
  const rules: PricingRule[] = [];
  for (const season of seed.seasons) {
    const delta = seed.peak?.season === season ? seed.peak.delta : 0;
    for (const [pmin, pmax, factor] of tiers) {
      const cost = Math.round(seed.price * factor) + delta;
      const priced = priceRule(cost, supplements, pmin, DEFAULT_MARGIN);
      rules.push({
        id: demoId("pricing", `${seed.slug}:${season}:${pmin}`),
        trip_id: tripId,
        season,
        participant_min: pmin,
        participant_max: pmax,
        price_per_person: priced.price_per_person,
        supplements: priced.supplements,
        validity_start: DEMO_VALIDITY.start,
        validity_end: DEMO_VALIDITY.end,
        conditions: delta ? "Temporada alta" : null,
        cost: {
          cost_per_person: cost,
          cost_supplements: supplements,
          ...DEFAULT_MARGIN,
          priced_at: DEMO_TIMESTAMP,
        },
      });
    }
  }
  return rules;
}

export function buildTrip(seed: TripSeed): TripDetail {
  const id = demoId("trip", seed.slug);
  const destination = DESTINATIONS.find((d) => d.id === destinationId(seed.dest))!;
  const category = CATEGORIES.find((c) => c.id === categoryId(seed.category))!;
  if (seed.itinerary.length !== seed.days) throw new Error(`${seed.slug}: itinerary must have ${seed.days} days`);
  const images = seed.gallery ?? destinationImages(seed.dest);
  return {
    id,
    name: seed.name,
    slug: seed.slug,
    short_description: seed.short,
    description: seed.description,
    destination_id: destination.id,
    duration_days: seed.days,
    category_id: category.id,
    interests: (seed.interests ?? []).filter((i) => i !== seed.category),
    recommended_group_types: seed.groups,
    min_participants: seed.min,
    max_participants: seed.max,
    seasons: seed.seasons,
    departure_cities: seed.departures,
    main_image: images[0] ?? null,
    gallery: images.slice(1),
    itinerary: seed.itinerary.map(([title, description], i) => ({ day: i + 1, title, description })),
    conditions: seed.conditions ?? DEFAULT_CONDITIONS,
    tags: ["DEMO", ...seed.tags],
    publication_status: "published",
    data_status: "demo",
    source_type: "third_party",
    provider_id: providerId(defaultProvider(seed, destination.region)),
    external_ref: `DEMO-${seed.slug.toUpperCase()}`,
    meal_plan: mealPlan(seed),
    accommodation_level: accommodationLevel(seed),
    availability_status: seed.availability ?? "available",
    available_places: seed.places ?? null,
    price_checked_at: DEMO_TIMESTAMP,
    created_at: DEMO_TIMESTAMP,
    updated_at: DEMO_TIMESTAMP,
    destination,
    category,
    pricing_rules: pricingRules(seed, id),
    activities: seed.activities.map(([name, description, cat], i) => ({
      id: demoId("activity", `${seed.slug}:${i}`), trip_id: id, name, description, category: cat ?? seed.category,
    })),
    accommodations: [
      {
        id: demoId("accommodation", seed.slug),
        trip_id: id,
        name: seed.accommodation.name,
        accommodation_type: seed.accommodation.type,
        capacity: seed.accommodation.capacity ?? null,
        features: seed.accommodation.features,
      },
    ],
    transports: seed.transports.map(([transport_type, origin, dest, details], i) => ({
      id: demoId("transport", `${seed.slug}:${i}`), trip_id: id, transport_type, origin, destination: dest, details,
    })),
    services: [
      ...seed.included.map((name, i) => ({ id: demoId("service", `${seed.slug}:in:${i}`), trip_id: id, name, description: null, service_type: serviceType(name), included: true })),
      ...seed.excluded.map((name, i) => ({ id: demoId("service", `${seed.slug}:out:${i}`), trip_id: id, name, description: null, service_type: serviceType(name), included: false })),
    ],
  };
}

/**
 * Demo price history: every tariff gets its current record and a few offers
 * also show an earlier, cheaper provider price (cost change).
 */
export function buildPriceHistory(trips: TripDetail[], withPrevious: ReadonlySet<string>): PriceHistoryEntry[] {
  const out: PriceHistoryEntry[] = [];
  for (const t of trips) {
    for (const r of t.pricing_rules) {
      if (!r.cost) continue;
      const priced = priceRule(r.cost.cost_per_person, r.cost.cost_supplements, r.participant_min, DEFAULT_MARGIN);
      const base = {
        trip_id: t.id, season: r.season, participant_min: r.participant_min, participant_max: r.participant_max,
        margin_percent: DEFAULT_MARGIN.margin_percent, margin_cap_per_person: DEFAULT_MARGIN.margin_cap_per_person,
      };
      if (withPrevious.has(t.slug)) {
        const prevCost = Math.round(priced.package_cost * 0.96 * 100) / 100;
        const prevPriced = priceRule(prevCost, [], 1, DEFAULT_MARGIN);
        out.push({
          ...base, id: demoId("history", `${r.id}:prev`), cost_per_person: prevCost,
          final_price_per_person: prevPriced.price_per_person, reason: "created",
          price_checked_at: DEMO_PREVIOUS_CHECK, recorded_at: DEMO_PREVIOUS_CHECK,
        });
      }
      out.push({
        ...base, id: demoId("history", r.id), cost_per_person: priced.package_cost,
        final_price_per_person: priced.price_per_person, reason: withPrevious.has(t.slug) ? "cost_change" : "created",
        price_checked_at: DEMO_TIMESTAMP, recorded_at: DEMO_TIMESTAMP,
      });
    }
  }
  return out;
}
