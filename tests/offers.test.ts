import { describe, expect, it } from "vitest";
import { DemoRepository } from "@/lib/data/demo-repository";
import { providerId } from "@/lib/data/seed/providers";
import type { SessionUser } from "@/lib/domain/types";
import { interpretQuery } from "@/lib/ai/interpret";
import { DEFAULT_MARGIN, finalPrice, marginFor, priceRule } from "@/lib/pricing/margin";
import { ForbiddenError, importProviderOffers, saveProvider, updateMarginSettings } from "@/lib/services/admin";
import { rankTrips } from "@/lib/search/search-service";
import { connectionStatus } from "@/lib/providers/connectors";
import { TODAY, places, trips } from "./helpers";

const ADMIN: SessionUser = { id: "a", email: "admin@example.com", role: "admin", fullName: null };
const PUBLIC_USER: SessionUser = { id: "u", email: "user@example.com", role: "public", fullName: null };

describe("margin formula: coste + min(5 % del coste, 150 €)", () => {
  it.each([
    [500, 525],
    [1000, 1050],
    [1500, 1575],
    [3000, 3150],
    [4000, 4150],
    [0, 0],
  ])("%d € → %d €", (cost, final) => {
    expect(finalPrice(cost, DEFAULT_MARGIN)).toBe(final);
  });

  it("respects configurable percent and cap and rounds to cents", () => {
    expect(marginFor(333.33, { margin_percent: 7, margin_cap_per_person: 150 })).toBe(23.33);
    expect(finalPrice(1000, { margin_percent: 10, margin_cap_per_person: 60 })).toBe(1060);
    expect(finalPrice(1000, { margin_percent: 0, margin_cap_per_person: 150 })).toBe(1000);
  });

  it("folds mandatory per-person supplements into the price and caps the whole package", () => {
    const r = priceRule(2950, [
      { name: "Tasas", amount: 100, per: "person", optional: false },
      { name: "Excursión opcional", amount: 80, per: "person", optional: true },
      { name: "Guía", amount: 600, per: "group", optional: false },
    ], 20, DEFAULT_MARGIN);
    // Paquete obligatorio por persona: 3050 → margen limitado a 150 €.
    expect(r.package_cost).toBe(3050);
    expect(r.price_per_person).toBe(3200);
    const tasas = r.supplements.find((s) => s.name === "Tasas")!;
    expect(tasas).toMatchObject({ amount: 0, included_in_price: true });
    // El tope ya se ha alcanzado: el opcional no añade más margen.
    expect(r.supplements.find((s) => s.name === "Excursión opcional")!.amount).toBe(80);
    // Suplemento de grupo: sin margen restante por persona → importe de origen.
    expect(r.supplements.find((s) => s.name === "Guía")!.amount).toBe(600);
  });

  it("adds a proportional margin to supplements while the cap is not reached", () => {
    const r = priceRule(400, [
      { name: "Seguro", amount: 20, per: "person", optional: true },
      { name: "Autocar", amount: 1000, per: "group", optional: false },
    ], 20, DEFAULT_MARGIN);
    expect(r.price_per_person).toBe(420);
    expect(r.supplements.find((s) => s.name === "Seguro")!.amount).toBe(21);
    expect(r.supplements.find((s) => s.name === "Autocar")!.amount).toBe(1050);
  });
});

describe("demo offers keep cost private", () => {
  it("public lists never contain the provider cost", async () => {
    const r = DemoRepository.fresh();
    const published = await r.listPublishedTrips();
    expect(published.length).toBeGreaterThan(25);
    for (const t of published) for (const rule of t.pricing_rules) expect(rule.cost).toBeUndefined();
    const admin = await r.listAllTrips();
    expect(admin.every((t) => t.pricing_rules.every((rule) => rule.cost && rule.cost.cost_per_person >= 0))).toBe(true);
  });
});

describe("margin administration", () => {
  it("only admins can change the margin", async () => {
    const r = DemoRepository.fresh();
    await expect(updateMarginSettings(null, r, { margin_percent: 6, margin_cap_per_person: 100 })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(updateMarginSettings(PUBLIC_USER, r, { margin_percent: 6, margin_cap_per_person: 100 })).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("rejects out-of-range settings", async () => {
    const r = DemoRepository.fresh();
    expect((await updateMarginSettings(ADMIN, r, { margin_percent: 80, margin_cap_per_person: 100 })).status).toBe("error");
    expect((await updateMarginSettings(ADMIN, r, { margin_percent: 5, margin_cap_per_person: -1 })).status).toBe("error");
  });

  it("reprices every tariff from its cost and records history", async () => {
    const r = DemoRepository.fresh();
    const before = (await r.listAllTrips()).find((t) => t.slug === "sevilla-cordoba-escapada-cultural")!;
    const rule = before.pricing_rules[0];
    const res = await updateMarginSettings(ADMIN, r, { margin_percent: 10, margin_cap_per_person: 150 });
    expect(res.status).toBe("success");
    const after = (await r.listAllTrips()).find((t) => t.slug === "sevilla-cordoba-escapada-cultural")!;
    const ruleAfter = after.pricing_rules.find((x) => x.id === rule.id)!;
    const packageCost = rule.cost!.cost_per_person + 6; // suplemento obligatorio por persona de la demo
    expect(ruleAfter.price_per_person).toBe(finalPrice(packageCost, { margin_percent: 10, margin_cap_per_person: 150 }));
    expect((await r.getMarginSettings()).margin_percent).toBe(10);
    const history = await r.listPriceHistory({ trip_id: after.id });
    expect(history.some((h) => h.reason === "margin_change")).toBe(true);
  });
});

const feedOffer = (overrides: Record<string, unknown> = {}) => ({
  external_ref: "PEN-001",
  name: "Granada monumental en grupo",
  short_description: "Tres días en Granada con Alhambra y Albaicín",
  description: "Programa de tres días con visita guiada a la Alhambra, paseo por el Albaicín y alojamiento en hotel céntrico.",
  destination: { city: "Sevilla", country: "España" },
  category: "culture",
  group_types: ["cultural", "seniors"],
  duration_days: 3,
  min_participants: 20,
  max_participants: 50,
  availability: { status: "available", places: 50 },
  price_checked_at: "2026-12-10",
  tariffs: [{ participant_min: 20, participant_max: 50, cost_per_person: 300 }],
  ...overrides,
});
const feed = (offers: unknown[]) => JSON.stringify({ format: "tripclass.offers.v1", offers });

describe("provider feed import", () => {
  it("requires an admin and an active agreement", async () => {
    const r = DemoRepository.fresh();
    await expect(importProviderOffers(PUBLIC_USER, r, providerId("peninsular"), feed([feedOffer()]))).rejects.toBeInstanceOf(ForbiddenError);
    const pending = await importProviderOffers(ADMIN, r, providerId("europa"), feed([feedOffer()]));
    expect(pending.status).toBe("error");
  });

  it("rejects unknown formats and invalid JSON", async () => {
    const r = DemoRepository.fresh();
    expect((await importProviderOffers(ADMIN, r, providerId("peninsular"), "{not json")).status).toBe("error");
    expect((await importProviderOffers(ADMIN, r, providerId("peninsular"), JSON.stringify({ format: "other", offers: [] }))).status).toBe("error");
  });

  it("imports valid offers as drafts priced with the margin, and updates on re-import", async () => {
    const r = DemoRepository.fresh();
    const res = await importProviderOffers(ADMIN, r, providerId("peninsular"), feed([feedOffer(), feedOffer({ external_ref: "PEN-BAD", tariffs: [] })]));
    expect(res.status).toBe("success");
    if (res.status !== "success") return;
    expect(res.data).toMatchObject({ created: 1, updated: 0 });
    expect(res.data!.errors).toHaveLength(1);
    const id = await r.findTripIdByExternalRef(providerId("peninsular"), "PEN-001");
    const trip = await r.getTripById(id!);
    expect(trip).toMatchObject({ publication_status: "draft", data_status: "pending", provider_id: providerId("peninsular") });
    expect(trip!.pricing_rules[0].price_per_person).toBe(315);
    // Never shown publicly until an admin reviews and publishes it.
    expect((await r.listPublishedTrips()).some((t) => t.id === id)).toBe(false);

    const again = await importProviderOffers(ADMIN, r, providerId("peninsular"), feed([feedOffer({ tariffs: [{ participant_min: 20, participant_max: 50, cost_per_person: 320 }] })]));
    expect(again.status === "success" && again.data).toMatchObject({ created: 0, updated: 1 });
    expect((await r.getTripById(id!))!.pricing_rules[0].price_per_person).toBe(336);
    const history = await r.listPriceHistory({ trip_id: id! });
    expect(history.map((h) => h.final_price_per_person).sort()).toEqual([315, 336]);
  });

  it("reports offers whose destination is not in the catalogue", async () => {
    const r = DemoRepository.fresh();
    const res = await importProviderOffers(ADMIN, r, providerId("peninsular"), feed([feedOffer({ destination: { city: "Atlantis", country: "Mar" } })]));
    expect(res.status).toBe("error");
  });
});

describe("providers", () => {
  it("validates and stores providers; connection status never claims a live API", async () => {
    const r = DemoRepository.fresh();
    expect((await saveProvider(ADMIN, r, { name: "", provider_type: "agency" })).status).toBe("error");
    const ok = await saveProvider(ADMIN, r, {
      name: "Nueva agencia", provider_type: "agency", integration_type: "api", agreement_status: "active", active: "on",
    });
    expect(ok.status).toBe("success");
    const created = (await r.listProviders()).find((p) => p.name === "Nueva agencia")!;
    expect(connectionStatus(created)).toMatchObject({ kind: "api", ready: false });
  });
});

describe("the example request from the brief", () => {
  const QUERY =
    "Somos una asociación cultural de 35 personas de Soria. Queremos viajar tres días a Andalucía en octubre, con visitas guiadas, alojamiento de calidad media y un presupuesto máximo de 400 euros por persona";

  it("is understood and returns suitable Andalusian offers within budget first", async () => {
    const interpretation = await interpretQuery(QUERY, { places, today: TODAY });
    expect(interpretation.criteria).toMatchObject({
      group_type: "cultural", participants: 35, origin: "Soria", destination: "Andalucía",
      duration_days: 3, budget_max: 400, accommodation_level: "mid", activities: "visitas guiadas",
    });
    const ranked = rankTrips(trips, interpretation.criteria, { today: TODAY });
    expect(ranked.exact.length).toBeGreaterThan(0);
    const top = ranked.exact[0];
    expect(top.trip.slug).toBe("sevilla-cordoba-escapada-cultural");
    expect(top.quote.status).toBe("estimate");
    if (top.quote.status === "estimate") expect(top.quote.pricePerPersonWithSupplements).toBe(391.65);
    for (const s of ranked.exact) expect(s.trip.destination.area).toBe("Andalucía");
  });
});
