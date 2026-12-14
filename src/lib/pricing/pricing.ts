import type { Season } from "@/lib/domain/constants";
import type { PricingRule, Supplement } from "@/lib/domain/types";

/** Meteorological seasons (northern hemisphere). */
export function seasonForMonth(month: number): Season {
  if (month >= 3 && month <= 5) return "spring";
  if (month >= 6 && month <= 8) return "summer";
  if (month >= 9 && month <= 11) return "autumn";
  return "winter";
}

export function toISODate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export interface QuoteContext {
  participants?: number;
  season?: Season;
  /** Reference date (YYYY-MM-DD). Rules that expired before it are ignored. */
  today: string;
  /** Planned departure date (YYYY-MM-DD): only rules valid on that date apply. */
  travelDate?: string;
}

export type PriceQuote =
  | {
      status: "estimate";
      /** Final price per person of the applicable rule (mandatory per-person extras included). */
      pricePerPerson: number;
      /** Final price + mandatory per-group supplements spread per person. */
      pricePerPersonWithSupplements: number;
      /** Mandatory supplements still to add (per group). */
      mandatorySupplements: Supplement[];
      /** Mandatory supplements already included in the price. */
      includedSupplements: Supplement[];
      optionalSupplements: Supplement[];
      /** Whether the price was computed for the group's size/season or is a generic "from". */
      matchedContext: boolean;
      rule: PricingRule;
    }
  | { status: "consult"; reason: string };

function isCurrent(rule: PricingRule, today: string): boolean {
  return !rule.validity_end || rule.validity_end >= today;
}

function coversDate(rule: PricingRule, date: string): boolean {
  return (!rule.validity_start || rule.validity_start <= date) && (!rule.validity_end || rule.validity_end >= date);
}

function seasonMatches(rule: PricingRule, season?: Season): boolean {
  return !season || rule.season === "all" || rule.season === season;
}

function participantsMatch(rule: PricingRule, participants?: number): boolean {
  return participants === undefined || (participants >= rule.participant_min && participants <= rule.participant_max);
}

function supplementPerPerson(s: Supplement, participants?: number): number {
  if (s.per === "person") return s.amount;
  // Group supplements are spread across participants; without a group size
  // we use the rule's minimum as a conservative divisor upstream.
  return participants ? s.amount / participants : s.amount;
}

/**
 * Computes an orientative price for a trip. Never invents prices: if no
 * pricing rule applies, it returns status "consult".
 */
export function quoteTrip(rules: PricingRule[], ctx: QuoteContext): PriceQuote {
  let current = rules.filter((r) => isCurrent(r, ctx.today));
  if (current.length === 0) {
    return { status: "consult", reason: rules.length ? "Tarifas vigentes pendientes de confirmar" : "Precio a consultar" };
  }
  if (ctx.travelDate) {
    current = current.filter((r) => coversDate(r, ctx.travelDate!));
    if (!current.length) return { status: "consult", reason: "Sin tarifa vigente para esas fechas" };
  }

  const exact = current.filter((r) => seasonMatches(r, ctx.season) && participantsMatch(r, ctx.participants));
  const matchedContext = exact.length > 0;
  if (!matchedContext && (ctx.participants !== undefined || ctx.season !== undefined)) {
    // Prices exist but not for this group size / season: be explicit.
    const anySeason = current.filter((r) => seasonMatches(r, ctx.season));
    if (anySeason.length === 0 && ctx.season) {
      return { status: "consult", reason: "Sin tarifa publicada para esa temporada" };
    }
    if (ctx.participants !== undefined && !current.some((r) => participantsMatch(r, ctx.participants))) {
      return { status: "consult", reason: "Sin tarifa publicada para ese número de participantes" };
    }
  }
  const pool = matchedContext ? exact : current;
  const rule = pool.reduce((best, r) => (r.price_per_person < best.price_per_person ? r : best));

  const included = rule.supplements.filter((s) => s.included_in_price);
  const mandatory = rule.supplements.filter((s) => !s.optional && !s.included_in_price);
  const optional = rule.supplements.filter((s) => s.optional);
  const divisor = ctx.participants ?? rule.participant_min;
  const extra = mandatory.reduce((sum, s) => sum + supplementPerPerson(s, divisor), 0);

  return {
    status: "estimate",
    pricePerPerson: rule.price_per_person,
    pricePerPersonWithSupplements: Math.round((rule.price_per_person + extra) * 100) / 100,
    mandatorySupplements: mandatory,
    includedSupplements: included,
    optionalSupplements: optional,
    matchedContext,
    rule,
  };
}

/**
 * Lowest current final price per person ("desde"), including mandatory
 * per-group supplements spread over the largest group of each tariff.
 */
export function lowestPrice(rules: PricingRule[], today: string): number | null {
  const current = rules.filter((r) => isCurrent(r, today));
  if (!current.length) return null;
  return Math.min(
    ...current.map((r) => {
      const group = r.supplements.filter((s) => !s.optional && !s.included_in_price && s.per === "group");
      return Math.round((r.price_per_person + group.reduce((sum, s) => sum + s.amount / r.participant_max, 0)) * 100) / 100;
    }),
  );
}

/** Estimated group total (base + mandatory supplements). */
export function groupTotal(quote: PriceQuote, participants: number): number | null {
  if (quote.status !== "estimate") return null;
  const base = quote.pricePerPerson * participants;
  const supplements = quote.mandatorySupplements.reduce(
    (sum, s) => sum + (s.per === "person" ? s.amount * participants : s.amount),
    0,
  );
  return Math.round((base + supplements) * 100) / 100;
}
