import { SCORE_TUNING } from "@/config/search";
import { GROUP_TYPES, INTERESTS, REGIONS, SEASONS } from "@/lib/domain/constants";
import type { CatalogFilters, SearchCriteria, SortOption } from "@/lib/domain/schemas";
import type { TripSummary } from "@/lib/domain/types";
import { quoteTrip, type PriceQuote } from "@/lib/pricing/pricing";
import { formatEUR, normalizeText } from "@/lib/utils";
import { effectiveSeason, hasCriteria, scoreTrip, type ScoredTrip, type ScoreOptions } from "./scoring";
import { textRelevance } from "./text";

export interface RankedResults {
  exact: ScoredTrip[];
  alternatives: ScoredTrip[];
  totalConsidered: number;
}

function priceOf(q: PriceQuote): number | null {
  return q.status === "estimate" ? q.pricePerPersonWithSupplements : null;
}

export function sortScored(items: ScoredTrip[], sort: SortOption): ScoredTrip[] {
  const byPrice = (dir: 1 | -1) => (a: ScoredTrip, b: ScoredTrip) => {
    const pa = priceOf(a.quote);
    const pb = priceOf(b.quote);
    if (pa === null && pb === null) return 0;
    if (pa === null) return 1; // "consultar" always last
    if (pb === null) return -1;
    return (pa - pb) * dir;
  };
  const sorted = [...items];
  switch (sort) {
    case "price_asc": return sorted.sort(byPrice(1));
    case "price_desc": return sorted.sort(byPrice(-1));
    case "duration_asc": return sorted.sort((a, b) => a.trip.duration_days - b.trip.duration_days);
    case "duration_desc": return sorted.sort((a, b) => b.trip.duration_days - a.trip.duration_days);
    default:
      return sorted.sort((a, b) => (b.score ?? 0) - (a.score ?? 0) || a.trip.name.localeCompare(b.trip.name, "es"));
  }
}

/**
 * Ranks published trips against the criteria. Trips with no hard mismatch
 * are "exact"; the best of the rest are offered as alternatives together
 * with their differences.
 */
export function rankTrips(
  trips: TripSummary[],
  criteria: SearchCriteria,
  opts: ScoreOptions & { sort?: SortOption },
): RankedResults {
  // Sold-out offers are never proposed.
  const scored = trips.filter((t) => t.availability_status !== "sold_out").map((t) => scoreTrip(t, criteria, opts));
  const sort = opts.sort ?? "relevance";
  const exact = sortScored(scored.filter((s) => s.exact), sort);
  const alternatives = hasCriteria(criteria)
    ? sortScored(scored.filter((s) => !s.exact && (s.score ?? 0) >= SCORE_TUNING.minAlternativeScore), "relevance")
        .slice(0, SCORE_TUNING.maxAlternatives)
    : [];
  return { exact, alternatives, totalConsidered: trips.length };
}

/** Hard filtering for the catalog page. */
export function filterCatalog(trips: TripSummary[], f: CatalogFilters, today: string): ScoredTrip[] {
  const items: ScoredTrip[] = [];
  for (const trip of trips) {
    if (trip.availability_status === "sold_out") continue;
    if (f.region && trip.destination.region !== f.region) continue;
    if (f.category && trip.category.slug !== f.category && !trip.interests.includes(f.category)) continue;
    if (f.group_type && !trip.recommended_group_types.includes(f.group_type)) continue;
    if (f.season && !trip.seasons.includes(f.season)) continue;
    if (f.max_days && trip.duration_days > f.max_days) continue;
    if (f.participants && (f.participants < trip.min_participants || f.participants > trip.max_participants)) continue;
    const quote = quoteTrip(trip.pricing_rules, { participants: f.participants, season: f.season, today });
    if (f.max_price) {
      const p = priceOf(quote);
      if (p === null || p > f.max_price) continue;
    }
    let score: number | null = null;
    if (f.q) {
      const doc = [trip.name, trip.short_description, trip.tags.join(" "), trip.destination.city, trip.destination.country, trip.destination.area ?? "", trip.category.name].join(" ");
      const direct = normalizeText(doc).includes(normalizeText(f.q));
      const { factor } = textRelevance(f.q, doc);
      if (!direct && factor === 0) continue;
      score = Math.round((direct ? 1 : factor) * 100);
    }
    items.push({ trip, score, criteria: [], quote, exact: true, differences: [] });
  }
  return sortScored(items, f.sort);
}

/** One-line human summary of the criteria, for result page titles. */
export function summarizeCriteria(c: SearchCriteria): string {
  const parts: string[] = [];
  if (c.group_type) parts.push(GROUP_TYPES[c.group_type]);
  if (c.participants) parts.push(`${c.participants} participantes`);
  if (c.origin) parts.push(`desde ${c.origin}`);
  if (c.destination) parts.push(c.destination);
  else if (c.destination_region) parts.push(REGIONS[c.destination_region]);
  if (c.duration_days) parts.push(`${c.duration_days} días`);
  const season = effectiveSeason(c);
  if (season) parts.push(SEASONS[season].toLowerCase());
  if (c.budget_max) parts.push(`hasta ${formatEUR(c.budget_max)}/persona`);
  if (c.interests.length) parts.push(c.interests.map((i) => INTERESTS[i].toLowerCase()).join(", "));
  return parts.join(" · ");
}
