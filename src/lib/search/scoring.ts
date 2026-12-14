import { SCORE_TUNING, SCORE_WEIGHTS, type ScoreCriterion, type ScoreWeights } from "@/config/search";
import {
  ACCOMMODATION_LEVELS, ACCOMMODATION_LEVEL_KEYS, GROUP_TYPES, INTERESTS, MEAL_PLANS, MEAL_PLAN_KEYS, REGIONS, SEASONS,
  TRANSPORT_TYPES, type Interest, type Season,
} from "@/lib/domain/constants";
import type { SearchCriteria } from "@/lib/domain/schemas";
import type { TripSummary } from "@/lib/domain/types";
import { quoteTrip, seasonForMonth, type PriceQuote } from "@/lib/pricing/pricing";
import { formatEUR, normalizeText } from "@/lib/utils";
import { textRelevance } from "./text";

export type CriterionStatus = "match" | "partial" | "mismatch" | "unknown";

export interface CriterionResult {
  key: ScoreCriterion;
  label: string;
  status: CriterionStatus;
  /** 0..1 */
  factor: number;
  weight: number;
  points: number;
  detail: string;
}

export interface ScoredTrip {
  trip: TripSummary;
  /** 0..100, null when no criteria were provided. */
  score: number | null;
  criteria: CriterionResult[];
  quote: PriceQuote;
  /** True when no hard criterion is a mismatch. */
  exact: boolean;
  /** Human-readable differences vs. the request (for alternatives). */
  differences: string[];
}

export interface ScoreOptions {
  today: string;
  weights?: Partial<ScoreWeights>;
}

/** Criteria whose mismatch turns a trip into an "alternative". */
const HARD_CRITERIA: ReadonlySet<ScoreCriterion> = new Set([
  "destination", "budget", "group_type", "participants", "duration", "season", "interests", "availability",
]);

export function effectiveMonth(c: SearchCriteria): number | undefined {
  return c.month ?? (c.date_from ? Number(c.date_from.slice(5, 7)) : undefined);
}

export function effectiveSeason(c: SearchCriteria): Season | undefined {
  const month = effectiveMonth(c);
  return c.season ?? (month ? seasonForMonth(month) : undefined);
}

function result(
  key: ScoreCriterion,
  label: string,
  status: CriterionStatus,
  factor: number,
  detail: string,
  weights: ScoreWeights,
): CriterionResult {
  const weight = weights[key];
  return { key, label, status, factor, weight, points: Math.round(weight * factor * 10) / 10, detail };
}

function tripDocument(trip: TripSummary): string {
  return [
    trip.name, trip.short_description, trip.description, trip.tags.join(" "),
    trip.destination.city, trip.destination.country, trip.destination.area ?? "", trip.category.name,
    trip.activities.map((a) => a.name).join(" "),
  ].join(" ");
}

function activitiesDocument(trip: TripSummary): string {
  return [
    trip.activities.map((a) => `${a.name} ${a.description ?? ""}`).join(" "),
    trip.services.filter((s) => s.included).map((s) => s.name).join(" "),
    trip.itinerary.map((d) => `${d.title} ${d.description}`).join(" "),
    trip.short_description,
  ].join(" ");
}

export function scoreTrip(trip: TripSummary, c: SearchCriteria, opts: ScoreOptions): ScoredTrip {
  const w: ScoreWeights = { ...SCORE_WEIGHTS, ...opts.weights };
  const season = effectiveSeason(c);
  const quote = quoteTrip(trip.pricing_rules, { participants: c.participants, season, today: opts.today, travelDate: c.date_from });
  const out: CriterionResult[] = [];
  const place = `${trip.destination.city} (${trip.destination.country})`;

  // Destination (specific place and/or region)
  if (c.destination || c.destination_region) {
    const wanted = c.destination ? normalizeText(c.destination) : null;
    const placeMatch =
      wanted !== null &&
      [trip.destination.city, trip.destination.country, trip.destination.area ?? ""].filter(Boolean).some((p) => {
        const n = normalizeText(p);
        return n === wanted || n.includes(wanted) || wanted.includes(n);
      });
    const regionMatch = c.destination_region !== undefined && trip.destination.region === c.destination_region;
    if (placeMatch) out.push(result("destination", "Destino", "match", 1, place, w));
    else if (regionMatch && !wanted) out.push(result("destination", "Destino", "match", 1, `En ${REGIONS[trip.destination.region]}: ${place}`, w));
    else if (regionMatch) out.push(result("destination", "Destino", "partial", 0.5, `Otro destino en ${REGIONS[trip.destination.region]}: ${place}`, w));
    else out.push(result("destination", "Destino", "mismatch", 0, `Destino distinto: ${place}`, w));
  }

  // Interests
  if (c.interests.length) {
    const tripInterests = new Set<Interest>([trip.category.slug, ...trip.interests]);
    const hit = c.interests.filter((i) => tripInterests.has(i));
    const factor = hit.length / c.interests.length;
    const status: CriterionStatus = factor === 1 ? "match" : factor > 0 ? "partial" : "mismatch";
    const missing = c.interests.filter((i) => !tripInterests.has(i)).map((i) => INTERESTS[i].toLowerCase());
    const detail =
      status === "match"
        ? `Incluye ${hit.map((i) => INTERESTS[i].toLowerCase()).join(" y ")}`
        : status === "partial"
          ? `No incluye ${missing.join(", ")}`
          : `Orientado a ${trip.category.name.toLowerCase()}`;
    out.push(result("interests", "Intereses", status, factor, detail, w));
  }

  // Budget
  if (c.budget_max) {
    if (quote.status === "consult") {
      out.push(result("budget", "Presupuesto", "unknown", SCORE_TUNING.unknownFactor, quote.reason, w));
    } else {
      const price = quote.pricePerPersonWithSupplements;
      const limit = c.budget_max * (1 + SCORE_TUNING.budgetTolerance);
      if (price <= c.budget_max) out.push(result("budget", "Presupuesto", "match", 1, `Desde ${formatEUR(price)}/persona, dentro del presupuesto`, w));
      else if (price <= limit) out.push(result("budget", "Presupuesto", "partial", 0.5, `Supera el presupuesto en ${formatEUR(price - c.budget_max)}/persona`, w));
      else out.push(result("budget", "Presupuesto", "mismatch", 0, `Desde ${formatEUR(price)}/persona, por encima del presupuesto`, w));
    }
  }

  // Group type
  if (c.group_type) {
    const ok = trip.recommended_group_types.includes(c.group_type);
    out.push(
      ok
        ? result("group_type", "Tipo de grupo", "match", 1, `Recomendado para ${GROUP_TYPES[c.group_type].toLowerCase()}`, w)
        : result("group_type", "Tipo de grupo", "mismatch", 0, `Pensado para ${trip.recommended_group_types.map((g) => GROUP_TYPES[g].toLowerCase()).join(", ")}`, w),
    );
  }

  // Participants
  if (c.participants) {
    const n = c.participants;
    const { min_participants: min, max_participants: max } = trip;
    const tol = SCORE_TUNING.participantsTolerance;
    if (n >= min && n <= max) out.push(result("participants", "Participantes", "match", 1, `Admite grupos de ${min} a ${max}`, w));
    else if (n >= min * (1 - tol) && n <= max * (1 + tol))
      out.push(result("participants", "Participantes", "partial", 0.5, n < min ? `Mínimo recomendado: ${min} participantes` : `Máximo recomendado: ${max} participantes`, w));
    else out.push(result("participants", "Participantes", "mismatch", 0, `Para grupos de ${min} a ${max}`, w));
  }

  // Duration
  if (c.duration_days) {
    const diff = Math.abs(trip.duration_days - c.duration_days);
    const factor = SCORE_TUNING.durationFactors[diff] ?? 0;
    const status: CriterionStatus = diff === 0 ? "match" : factor > 0 ? "partial" : "mismatch";
    out.push(result("duration", "Duración", status, factor, diff === 0 ? `${trip.duration_days} días, como buscáis` : `${trip.duration_days} días (buscáis ${c.duration_days})`, w));
  }

  // Season
  if (season) {
    const ok = trip.seasons.includes(season);
    out.push(
      ok
        ? result("season", "Temporada", "match", 1, `Disponible en ${SEASONS[season].toLowerCase()}`, w)
        : result("season", "Temporada", "mismatch", 0, `No opera en ${SEASONS[season].toLowerCase()}`, w),
    );
  }

  // Accommodation level (soft)
  if (c.accommodation_level) {
    const want = ACCOMMODATION_LEVEL_KEYS.indexOf(c.accommodation_level);
    const level = trip.accommodation_level;
    if (!level) out.push(result("accommodation", "Alojamiento", "unknown", SCORE_TUNING.unknownFactor, "Categoría de alojamiento a confirmar", w));
    else {
      const diff = ACCOMMODATION_LEVEL_KEYS.indexOf(level) - want;
      const label = ACCOMMODATION_LEVELS[level];
      if (diff === 0) out.push(result("accommodation", "Alojamiento", "match", 1, label, w));
      else if (diff > 0) out.push(result("accommodation", "Alojamiento", "partial", 0.7, `Alojamiento superior al pedido: ${label.toLowerCase()}`, w));
      else out.push(result("accommodation", "Alojamiento", diff === -1 ? "partial" : "mismatch", diff === -1 ? 0.4 : 0, `Alojamiento más sencillo: ${label.toLowerCase()}`, w));
    }
  }

  // Transport (soft)
  if (c.transport_mode) {
    const modes = [...new Set(trip.transports.map((t) => t.transport_type))];
    const wanted = TRANSPORT_TYPES[c.transport_mode].toLowerCase();
    if (!modes.length) out.push(result("transport", "Transporte", "unknown", SCORE_TUNING.unknownFactor, "Transporte a convenir", w));
    else if (modes.includes(c.transport_mode)) out.push(result("transport", "Transporte", "match", 1, `Viaje en ${wanted}`, w));
    else out.push(result("transport", "Transporte", "mismatch", 0, `Viaje en ${modes.map((m) => TRANSPORT_TYPES[m].toLowerCase()).join(" y ")}, no en ${wanted}`, w));
  }

  // Meal plan (soft): more meals than requested is fine.
  if (c.meal_plan) {
    const plan = trip.meal_plan;
    if (!plan) out.push(result("meal_plan", "Régimen", "unknown", SCORE_TUNING.unknownFactor, "Régimen de comidas a confirmar", w));
    else {
      const diff = MEAL_PLAN_KEYS.indexOf(plan) - MEAL_PLAN_KEYS.indexOf(c.meal_plan);
      const label = MEAL_PLANS[plan].toLowerCase();
      if (diff >= 0) out.push(result("meal_plan", "Régimen", "match", 1, diff === 0 ? MEAL_PLANS[plan] : `Incluye más comidas: ${label}`, w));
      else out.push(result("meal_plan", "Régimen", diff === -1 ? "partial" : "mismatch", diff === -1 ? 0.4 : 0, `Menos comidas: ${label}`, w));
    }
  }

  // Requested activities (soft, text relevance over activities and services)
  if (c.activities) {
    const { factor, matched } = textRelevance(c.activities, activitiesDocument(trip));
    out.push(
      result(
        "activities", "Actividades",
        factor >= 0.6 ? "match" : factor > 0 ? "partial" : "mismatch",
        factor,
        factor >= 0.6 ? `Incluye ${c.activities}` : matched.length ? `Coincidencia parcial con «${c.activities}»` : `No incluye ${c.activities}`,
        w,
      ),
    );
  }

  // Availability: only evaluated for a known group size.
  if (c.participants) {
    const places = trip.available_places;
    if (trip.availability_status === "sold_out") out.push(result("availability", "Disponibilidad", "mismatch", 0, "Sin plazas disponibles", w));
    else if (places !== null && places < c.participants) out.push(result("availability", "Disponibilidad", "mismatch", 0, `Solo quedan ${places} plazas`, w));
    else if (trip.availability_status === "on_request") out.push(result("availability", "Disponibilidad", "partial", 0.6, "Disponibilidad bajo petición al proveedor", w));
    else if (trip.availability_status === "limited") out.push(result("availability", "Disponibilidad", "partial", 0.8, places !== null ? `Últimas plazas (${places})` : "Últimas plazas", w));
    else out.push(result("availability", "Disponibilidad", "match", 1, "Plazas disponibles", w));
  }

  // Origin (soft)
  if (c.origin) {
    const o = normalizeText(c.origin);
    if (!trip.departure_cities.length) out.push(result("origin", "Salida", "unknown", SCORE_TUNING.unknownFactor, "Ciudad de salida a convenir", w));
    else if (trip.departure_cities.some((d) => normalizeText(d) === o)) out.push(result("origin", "Salida", "match", 1, `Salida desde ${c.origin}`, w));
    else out.push(result("origin", "Salida", "partial", 0.3, `Salida desde ${c.origin} a consultar`, w));
  }

  // Free keywords (soft)
  if (c.keywords) {
    const { factor, matched } = textRelevance(c.keywords, tripDocument(trip));
    if (matched.length || factor === 0) {
      out.push(
        result(
          "keywords", "Palabras clave",
          factor >= 0.5 ? "match" : factor > 0 ? "partial" : "unknown",
          factor,
          matched.length ? `Coincide con: ${matched.join(", ")}` : "Sin coincidencias de texto",
          w,
        ),
      );
    }
  }

  const totalWeight = out.reduce((s, r) => s + r.weight, 0);
  const points = out.reduce((s, r) => s + r.weight * r.factor, 0);
  const score = totalWeight > 0 ? Math.round((points / totalWeight) * 100) : null;
  // A named destination is decisive: another place in the same region is an alternative, not an exact match.
  const exact = !out.some((r) => (r.status === "mismatch" && HARD_CRITERIA.has(r.key)) || (r.key === "destination" && r.status === "partial"));
  const differences = out.filter((r) => r.status === "mismatch" || (r.status === "partial" && HARD_CRITERIA.has(r.key))).map((r) => r.detail);

  return { trip, score, criteria: out, quote, exact, differences };
}

/** True when the criteria object carries at least one usable criterion. */
export function hasCriteria(c: SearchCriteria): boolean {
  return Boolean(
    c.group_type || c.participants || c.origin || c.destination_region || c.destination || c.season ||
      c.month || c.date_from || c.duration_days || c.budget_max || c.interests.length || c.keywords ||
      c.accommodation_level || c.transport_mode || c.meal_plan || c.activities,
  );
}
