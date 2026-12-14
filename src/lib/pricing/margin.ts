import type { MarginSettings, Supplement } from "@/lib/domain/types";

/**
 * Commercial margin.
 *
 *   final price = acquisition cost + min(margin % × cost, cap per person)
 *
 * The margin is applied to the COMPLETE per-person cost of the package
 * (base price + mandatory per-person supplements), so the customer never
 * sees an incomplete price. Defaults: 5 % with a 150 € cap per person.
 *
 * The margin is internal data: public pages only receive the final prices
 * computed here (see priceRule) and never the cost or the margin.
 */
export const DEFAULT_MARGIN: Pick<MarginSettings, "margin_percent" | "margin_cap_per_person"> = {
  margin_percent: 5,
  margin_cap_per_person: 150,
};

type Margin = Pick<MarginSettings, "margin_percent" | "margin_cap_per_person">;

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Margin in euros for a per-person cost. */
export function marginFor(cost: number, m: Margin): number {
  if (cost <= 0) return 0;
  return round2(Math.min((cost * m.margin_percent) / 100, m.margin_cap_per_person));
}

/** Final price for a per-person cost. */
export function finalPrice(cost: number, m: Margin): number {
  return round2(cost + marginFor(cost, m));
}

export interface PricedRule {
  /** Final public price per person (cost + mandatory per-person supplements + margin). */
  price_per_person: number;
  /** Public supplements with final amounts. */
  supplements: Supplement[];
  /** Internal: complete per-person package cost and margin applied to it. */
  package_cost: number;
  margin: number;
}

/**
 * Converts a provider tariff (costs) into the public tariff.
 *
 * - Mandatory per-person supplements are folded into the price and listed
 *   as "incluido" (amount 0, included_in_price).
 * - Optional per-person supplements are priced as the extra the customer
 *   pays when adding them: final(package + supplement) − final(package),
 *   so the cap per person is respected.
 * - Per-group supplements get the margin percentage, limited by the
 *   remaining cap × minimum group size, which keeps the margin per person
 *   under the cap for any group within the tariff.
 */
export function priceRule(
  costPerPerson: number,
  costSupplements: Supplement[],
  participantMin: number,
  m: Margin,
): PricedRule {
  const mandatoryPerPerson = costSupplements.filter((s) => !s.optional && s.per === "person");
  const packageCost = round2(costPerPerson + mandatoryPerPerson.reduce((sum, s) => sum + s.amount, 0));
  const price = finalPrice(packageCost, m);
  const margin = round2(price - packageCost);
  const remainingCap = Math.max(0, m.margin_cap_per_person - margin);

  const supplements: Supplement[] = costSupplements.map((s) => {
    if (!s.optional && s.per === "person") return { ...s, amount: 0, included_in_price: true };
    if (s.per === "person") return { ...s, amount: round2(finalPrice(packageCost + s.amount, m) - price) };
    const groupMargin = Math.min((s.amount * m.margin_percent) / 100, remainingCap * Math.max(1, participantMin));
    return { ...s, amount: round2(s.amount + groupMargin) };
  });

  return { price_per_person: price, supplements, package_cost: packageCost, margin };
}
