import { describe, expect, it } from "vitest";
import { searchCriteriaSchema } from "@/lib/domain/schemas";
import { scoreTrip } from "@/lib/search/scoring";
import { filterCatalog, rankTrips, summarizeCriteria } from "@/lib/search/search-service";
import { catalogFiltersSchema } from "@/lib/domain/schemas";
import { TODAY, bySlug, trips } from "./helpers";

const criteria = (c: Record<string, unknown>) => searchCriteriaSchema.parse(c);

describe("scoring", () => {
  it("gives 100 to a trip matching every criterion and explains why", () => {
    const roma = bySlug("roma-clasica-bachillerato");
    const s = scoreTrip(roma, criteria({
      group_type: "school", participants: 50, destination_region: "europe", duration_days: 5,
      season: "autumn", budget_max: 650, interests: ["culture", "leisure"],
    }), { today: TODAY });
    expect(s.score).toBe(100);
    expect(s.exact).toBe(true);
    expect(s.criteria.map((c) => c.key).sort()).toEqual(["availability", "budget", "destination", "duration", "group_type", "interests", "participants", "season"]);
    expect(s.criteria.every((c) => c.status === "match")).toBe(true);
  });

  it("only weighs criteria the user provided", () => {
    const s = scoreTrip(bySlug("roma-clasica-bachillerato"), criteria({ duration_days: 5 }), { today: TODAY });
    expect(s.criteria).toHaveLength(1);
    expect(s.score).toBe(100);
  });

  it("treats out-of-budget trips as alternatives with explicit differences", () => {
    const s = scoreTrip(bySlug("nueva-york-graduacion"), criteria({ budget_max: 600 }), { today: TODAY });
    expect(s.exact).toBe(false);
    expect(s.differences[0]).toMatch(/por encima del presupuesto/);
  });

  it("marks a slightly higher price as partial within tolerance", () => {
    // Roma 50 pax spring: coste 590 + 45 = 635 € → precio final 635 + 5 % = 666,75 €
    const s = scoreTrip(bySlug("roma-clasica-bachillerato"), criteria({ budget_max: 620, participants: 50, season: "spring" }), { today: TODAY });
    const budget = s.criteria.find((c) => c.key === "budget")!;
    expect(budget.status).toBe("partial");
    expect(s.exact).toBe(true);
  });

  it("does not guess prices for trips without tariffs", () => {
    const s = scoreTrip(bySlug("japon-cultura-y-tecnologia"), criteria({ budget_max: 3000 }), { today: TODAY });
    expect(s.quote.status).toBe("consult");
    expect(s.criteria[0].status).toBe("unknown");
  });

  it("honours custom weights", () => {
    const c = criteria({ duration_days: 5, interests: ["beach"] });
    const roma = bySlug("roma-clasica-bachillerato");
    const a = scoreTrip(roma, c, { today: TODAY }).score!;
    const b = scoreTrip(roma, c, { today: TODAY, weights: { interests: 0 } }).score!;
    expect(b).toBeGreaterThan(a);
  });
});

describe("ranking", () => {
  it("returns European cultural trips for the reference school query", () => {
    const r = rankTrips(trips, criteria({
      group_type: "school", participants: 50, origin: "Soria", destination_region: "europe",
      duration_days: 5, season: "spring", budget_max: 650, interests: ["culture", "leisure"],
    }), { today: TODAY });
    expect(r.exact.length).toBeGreaterThan(0);
    expect(r.exact[0].trip.destination.region).toBe("europe");
    expect(r.exact.map((x) => x.trip.slug)).toContain("roma-clasica-bachillerato");
    for (const x of r.exact) expect(x.differences.join()).not.toMatch(/por encima del presupuesto/);
  });

  it("offers close alternatives when nothing matches exactly", () => {
    const r = rankTrips(trips, criteria({ destination: "Roma", budget_max: 300, interests: ["culture"] }), { today: TODAY });
    expect(r.exact).toHaveLength(0);
    expect(r.alternatives.length).toBeGreaterThan(0);
    expect(r.alternatives.every((a) => a.differences.length > 0)).toBe(true);
  });

  it("sorts by price with 'consult' trips last", () => {
    const r = rankTrips(trips, criteria({}), { today: TODAY, sort: "price_asc" });
    const prices = r.exact.map((x) => (x.quote.status === "estimate" ? x.quote.pricePerPersonWithSupplements : Infinity));
    expect([...prices].sort((a, b) => a - b)).toEqual(prices);
    expect(r.exact.at(-1)!.quote.status).toBe("consult");
  });

  it("summarises criteria in Spanish", () => {
    expect(summarizeCriteria(criteria({ group_type: "school", participants: 50, destination_region: "europe", budget_max: 650 })).replace(/\u00a0/g, " "))
      .toBe("Colegio o instituto · 50 participantes · Europa · hasta 650 €/persona");
  });
});

describe("catalog filters", () => {
  const f = (v: Record<string, unknown>) => catalogFiltersSchema.parse(v);

  it("filters by region, category and group type", () => {
    const res = filterCatalog(trips, f({ region: "spain", category: "adventure", group_type: "school" }), TODAY);
    expect(res.length).toBeGreaterThan(0);
    for (const r of res) {
      expect(r.trip.destination.region).toBe("spain");
      expect([r.trip.category.slug, ...r.trip.interests]).toContain("adventure");
      expect(r.trip.recommended_group_types).toContain("school");
    }
  });

  it("filters by max price and duration, excluding unpriced trips", () => {
    const res = filterCatalog(trips, f({ max_price: 400, max_days: 4 }), TODAY);
    expect(res.length).toBeGreaterThan(0);
    for (const r of res) {
      expect(r.trip.duration_days).toBeLessThanOrEqual(4);
      expect(r.quote.status).toBe("estimate");
    }
  });

  it("supports accent-insensitive text search", () => {
    const res = filterCatalog(trips, f({ q: "paris" }), TODAY);
    expect(res.map((r) => r.trip.slug)).toContain("paris-cultura-y-parque-tematico");
  });

  it("filters by participants range", () => {
    const res = filterCatalog(trips, f({ participants: 120 }), TODAY);
    for (const r of res) expect(r.trip.max_participants).toBeGreaterThanOrEqual(120);
  });
});
