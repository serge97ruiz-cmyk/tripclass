import { describe, expect, it } from "vitest";
import { groupTotal, lowestPrice, quoteTrip, seasonForMonth } from "@/lib/pricing/pricing";
import type { PricingRule } from "@/lib/domain/types";

const rule = (p: Partial<PricingRule>): PricingRule => ({
  id: "r", trip_id: "t", season: "all", participant_min: 10, participant_max: 40, price_per_person: 500,
  supplements: [], validity_start: "2026-09-01", validity_end: "2027-08-31", conditions: null, ...p,
});

describe("pricing", () => {
  it("maps months to seasons", () => {
    expect(seasonForMonth(4)).toBe("spring");
    expect(seasonForMonth(7)).toBe("summer");
    expect(seasonForMonth(10)).toBe("autumn");
    expect(seasonForMonth(1)).toBe("winter");
    expect(seasonForMonth(12)).toBe("winter");
  });

  it("returns consult when there are no rules (never invents prices)", () => {
    expect(quoteTrip([], { today: "2026-12-13" })).toEqual({ status: "consult", reason: "Precio a consultar" });
  });

  it("ignores expired rules", () => {
    const q = quoteTrip([rule({ validity_end: "2026-01-01" })], { today: "2026-12-13" });
    expect(q.status).toBe("consult");
  });

  it("picks the cheapest rule matching participants and season", () => {
    const rules = [
      rule({ id: "small", participant_min: 10, participant_max: 25, price_per_person: 560 }),
      rule({ id: "big", participant_min: 26, participant_max: 60, price_per_person: 500 }),
      rule({ id: "summer", season: "summer", participant_min: 10, participant_max: 60, price_per_person: 450 }),
    ];
    const q = quoteTrip(rules, { participants: 20, season: "spring", today: "2026-12-13" });
    expect(q.status === "estimate" && q.rule.id).toBe("small");
    const q2 = quoteTrip(rules, { participants: 50, season: "summer", today: "2026-12-13" });
    expect(q2.status === "estimate" && q2.rule.id).toBe("summer");
  });

  it("reports when no tariff exists for the group size", () => {
    const q = quoteTrip([rule({})], { participants: 200, today: "2026-12-13" });
    expect(q).toEqual({ status: "consult", reason: "Sin tarifa publicada para ese número de participantes" });
  });

  it("adds mandatory supplements per person and spreads group supplements", () => {
    const r = rule({
      supplements: [
        { name: "Tasas", amount: 10, per: "person", optional: false },
        { name: "Guía", amount: 200, per: "group", optional: false },
        { name: "Individual", amount: 90, per: "person", optional: true },
      ],
    });
    const q = quoteTrip([r], { participants: 20, today: "2026-12-13" });
    expect(q.status).toBe("estimate");
    if (q.status !== "estimate") return;
    expect(q.pricePerPersonWithSupplements).toBe(520);
    expect(q.optionalSupplements).toHaveLength(1);
    expect(groupTotal(q, 20)).toBe(500 * 20 + 10 * 20 + 200);
  });

  it("computes the lowest current price", () => {
    expect(lowestPrice([rule({ price_per_person: 300 }), rule({ price_per_person: 250 })], "2026-12-13")).toBe(250);
    expect(lowestPrice([], "2026-12-13")).toBeNull();
  });
});
