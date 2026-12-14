import { randomUUID } from "node:crypto";
import type { PriceHistoryReason } from "@/lib/domain/constants";
import type { TripInput } from "@/lib/domain/schemas";
import type { MarginSettings, PricingRule, TripDetail } from "@/lib/domain/types";
import type { NewPriceHistoryEntry, PricedRuleRecord, TripRecord } from "@/lib/data/repository";
import { priceRule } from "@/lib/pricing/margin";

type Margin = Pick<MarginSettings, "margin_percent" | "margin_cap_per_person">;

/** Applies the margin to every tariff of a validated offer. */
export function priceTripInput(input: TripInput, margin: Margin, pricedAt = new Date().toISOString()): TripRecord {
  return {
    ...input,
    pricing_rules: input.pricing_rules.map((r): PricedRuleRecord => {
      const priced = priceRule(r.cost_per_person, r.supplements, r.participant_min, margin);
      return {
        id: randomUUID(),
        season: r.season,
        participant_min: r.participant_min,
        participant_max: r.participant_max,
        price_per_person: priced.price_per_person,
        supplements: priced.supplements,
        validity_start: r.validity_start,
        validity_end: r.validity_end,
        conditions: r.conditions,
        cost: {
          cost_per_person: r.cost_per_person,
          cost_supplements: r.supplements,
          margin_percent: margin.margin_percent,
          margin_cap_per_person: margin.margin_cap_per_person,
          priced_at: pricedAt,
        },
      };
    }),
  };
}

/** Re-prices stored tariffs with a new margin (costs unchanged). */
export function repriceRules(rules: PricingRule[], margin: Margin, pricedAt = new Date().toISOString()) {
  return rules
    .filter((r): r is PricingRule & { cost: NonNullable<PricingRule["cost"]> } => Boolean(r.cost))
    .map((r) => {
      const priced = priceRule(r.cost.cost_per_person, r.cost.cost_supplements, r.participant_min, margin);
      return {
        id: r.id,
        trip_id: r.trip_id,
        price_per_person: priced.price_per_person,
        supplements: priced.supplements,
        cost: { ...r.cost, ...margin, priced_at: pricedAt },
        previous_price: r.price_per_person,
        package_cost: priced.package_cost,
        rule: r,
      };
    });
}

const ruleKey = (r: Pick<PricingRule, "season" | "participant_min" | "participant_max">) =>
  `${r.season}|${r.participant_min}|${r.participant_max}`;

function packageCost(r: Pick<PricedRuleRecord, "cost" | "participant_min">): number {
  return priceRule(r.cost.cost_per_person, r.cost.cost_supplements, r.participant_min, {
    margin_percent: r.cost.margin_percent,
    margin_cap_per_person: r.cost.margin_cap_per_person,
  }).package_cost;
}

/**
 * History records for a saved offer: one per tariff that is new or whose
 * cost or final price changed compared with the previous version.
 */
export function historyForSave(
  tripId: string,
  previous: TripDetail | null,
  record: TripRecord,
  reason?: PriceHistoryReason,
): NewPriceHistoryEntry[] {
  const before = new Map((previous?.pricing_rules ?? []).map((r) => [ruleKey(r), r]));
  const out: NewPriceHistoryEntry[] = [];
  for (const r of record.pricing_rules) {
    const cost = packageCost(r);
    const prev = before.get(ruleKey(r));
    const prevCost = prev?.cost ? packageCost({ cost: prev.cost, participant_min: prev.participant_min }) : null;
    if (prev && prevCost === cost && prev.price_per_person === r.price_per_person) continue;
    out.push({
      trip_id: tripId,
      season: r.season,
      participant_min: r.participant_min,
      participant_max: r.participant_max,
      cost_per_person: cost,
      final_price_per_person: r.price_per_person,
      margin_percent: r.cost.margin_percent,
      margin_cap_per_person: r.cost.margin_cap_per_person,
      reason: reason ?? (prev ? "cost_change" : "created"),
      price_checked_at: record.price_checked_at ? `${record.price_checked_at}T00:00:00.000Z` : null,
    });
  }
  return out;
}
