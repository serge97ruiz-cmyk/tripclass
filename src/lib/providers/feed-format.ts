import { z } from "zod";
import {
  ACCOMMODATION_LEVEL_KEYS, ACCOMMODATION_TYPE_KEYS, AVAILABILITY_STATUS_KEYS, GROUP_TYPE_KEYS, INTEREST_KEYS,
  MEAL_PLAN_KEYS, PRICING_SEASON_KEYS, SEASON_KEYS, TRANSPORT_TYPE_KEYS,
} from "@/lib/domain/constants";

/**
 * Normalised offer feed, version 1 ("tripclass.offers.v1").
 *
 * This is the format TripClass accepts from providers that have an
 * agreement in force (feeds, exports or adapters written on top of their
 * official API). Documented in docs/proveedores.md. Prices are the
 * provider's COST: TripClass applies its margin on import.
 */
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha AAAA-MM-DD");
const text = (max: number) => z.string().trim().max(max);

export const feedSupplementSchema = z.object({
  name: text(120).min(1),
  amount: z.number().min(0).max(100000),
  per: z.enum(["person", "group"]).default("person"),
  optional: z.boolean().default(true),
});

export const feedTariffSchema = z.object({
  season: z.enum(PRICING_SEASON_KEYS).default("all"),
  participant_min: z.number().int().min(1).max(2000),
  participant_max: z.number().int().min(1).max(2000),
  cost_per_person: z.number().min(0).max(100000),
  currency: z.literal("EUR").default("EUR"),
  supplements: z.array(feedSupplementSchema).max(20).default([]),
  valid_from: isoDate.nullable().default(null),
  valid_until: isoDate.nullable().default(null),
  conditions: text(1000).nullable().default(null),
});

export const feedOfferSchema = z.object({
  external_ref: text(120).min(1),
  name: text(160).min(3),
  short_description: text(280).min(10),
  description: text(8000).min(20),
  destination: z.object({ city: text(80).min(2), country: text(80).min(2) }),
  category: z.enum(INTEREST_KEYS),
  interests: z.array(z.enum(INTEREST_KEYS)).max(9).default([]),
  group_types: z.array(z.enum(GROUP_TYPE_KEYS)).min(1).max(10),
  duration_days: z.number().int().min(1).max(60),
  min_participants: z.number().int().min(1).max(2000),
  max_participants: z.number().int().min(1).max(2000),
  seasons: z.array(z.enum(SEASON_KEYS)).max(4).default([]),
  departure_cities: z.array(text(80)).max(60).default([]),
  meal_plan: z.enum(MEAL_PLAN_KEYS).nullable().default(null),
  accommodation_level: z.enum(ACCOMMODATION_LEVEL_KEYS).nullable().default(null),
  availability: z
    .object({ status: z.enum(AVAILABILITY_STATUS_KEYS), places: z.number().int().min(0).nullable().default(null) })
    .default({ status: "on_request", places: null }),
  price_checked_at: isoDate,
  images: z.array(z.url()).max(20).default([]),
  itinerary: z.array(z.object({ title: text(160).min(1), description: text(2000).default("") })).max(60).default([]),
  activities: z.array(z.object({ name: text(160).min(1), description: text(1000).nullable().default(null) })).max(50).default([]),
  accommodations: z
    .array(z.object({ name: text(160).min(1), type: z.enum(ACCOMMODATION_TYPE_KEYS), capacity: z.number().int().min(1).nullable().default(null), features: z.array(text(80)).max(30).default([]) }))
    .max(10)
    .default([]),
  transports: z
    .array(z.object({ type: z.enum(TRANSPORT_TYPE_KEYS), origin: text(120).nullable().default(null), destination: text(120).nullable().default(null), details: text(1000).nullable().default(null) }))
    .max(20)
    .default([]),
  included: z.array(text(160)).max(50).default([]),
  excluded: z.array(text(160)).max(50).default([]),
  conditions: text(4000).nullable().default(null),
  tariffs: z.array(feedTariffSchema).min(1, "Cada oferta necesita al menos una tarifa").max(30),
});
export type FeedOffer = z.infer<typeof feedOfferSchema>;

export const offerFeedSchema = z.object({
  format: z.literal("tripclass.offers.v1", { error: "Formato no soportado: se espera tripclass.offers.v1" }),
  generated_at: z.string().optional(),
  offers: z.array(z.unknown()).min(1, "El feed no contiene ofertas").max(500, "Máximo 500 ofertas por importación"),
});

/** Maximum size of a pasted/uploaded feed. */
export const MAX_FEED_BYTES = 1_000_000;
