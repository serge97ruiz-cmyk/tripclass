import { z } from "zod";
import {
  ACCOMMODATION_TYPE_KEYS, DATA_STATUS_KEYS, GROUP_TYPE_KEYS, INQUIRY_SOURCE_KEYS,
  INQUIRY_STATUS_KEYS, INTEREST_KEYS, PRICING_SEASON_KEYS, PUBLICATION_STATUS_KEYS, REGION_KEYS,
  SEASON_KEYS, SERVICE_TYPE_KEYS, SOURCE_TYPE_KEYS, SPECIAL_NEED_KEYS, TRANSPORT_TYPE_KEYS,
} from "./constants";

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

/** Trims and strips control characters; empty strings become undefined. */
const cleanText = (max: number) =>
  z
    .string()
    .transform((s) => s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim())
    .pipe(z.string().max(max, `Máximo ${max} caracteres`));

const optionalText = (max: number) =>
  z.preprocess(
    (v) => (typeof v === "string" && v.trim() === "" ? undefined : v === null ? undefined : v),
    cleanText(max).optional(),
  );

/** Accepts numbers or numeric strings (form data); empty → undefined. */
const optionalInt = (min: number, max: number) =>
  z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? undefined : typeof v === "string" ? Number(v) : v),
    z.number({ error: "Debe ser un número" }).int("Debe ser un número entero").min(min, `Mínimo ${min}`).max(max, `Máximo ${max}`).optional(),
  );

const optionalEnum = <T extends readonly [string, ...string[]]>(values: T) =>
  z.preprocess((v) => (v === "" || v === null ? undefined : v), z.enum(values).optional());

/** Accepts arrays or comma-separated strings; drops unknown values. */
const enumList = <T extends readonly [string, ...string[]]>(values: T) =>
  z.preprocess((v) => {
    const arr = Array.isArray(v) ? v : typeof v === "string" && v ? v.split(",") : [];
    const allowed = new Set<string>(values);
    return [...new Set(arr.map((x) => String(x).trim()).filter((x) => allowed.has(x)))];
  }, z.array(z.enum(values)));

/* ------------------------------------------------------------------ */
/* Search                                                              */
/* ------------------------------------------------------------------ */

/**
 * Structured search criteria. Produced by the structured search form (query
 * string) or by the AI/heuristic interpreter. Every field is optional: the
 * scoring only considers the criteria the user actually provided.
 */
export const searchCriteriaSchema = z.object({
  group_type: optionalEnum(GROUP_TYPE_KEYS),
  participants: optionalInt(1, 2000),
  origin: optionalText(80),
  destination_region: optionalEnum(REGION_KEYS),
  /** Free text: a specific country or city ("Roma", "Italia"). */
  destination: optionalText(80),
  season: optionalEnum(SEASON_KEYS),
  /** Preferred month 1-12 (from a date); used to derive the season. */
  month: optionalInt(1, 12),
  duration_days: optionalInt(1, 60),
  budget_max: optionalInt(1, 100000),
  interests: enumList(INTEREST_KEYS).default([]),
  special_needs: enumList(SPECIAL_NEED_KEYS).default([]),
  /** Observations / free keywords used for text relevance. */
  keywords: optionalText(300),
});
export type SearchCriteria = z.infer<typeof searchCriteriaSchema>;

export const SORT_OPTIONS = {
  relevance: "Mejor adecuación",
  price_asc: "Precio: de menor a mayor",
  price_desc: "Precio: de mayor a menor",
  duration_asc: "Duración: más cortos",
  duration_desc: "Duración: más largos",
} as const;
export type SortOption = keyof typeof SORT_OPTIONS;
export const SORT_KEYS = Object.keys(SORT_OPTIONS) as [SortOption, ...SortOption[]];

/** Hard filters for the catalog page (/viajes). */
export const catalogFiltersSchema = z.object({
  q: optionalText(120),
  region: optionalEnum(REGION_KEYS),
  category: optionalEnum(INTEREST_KEYS),
  group_type: optionalEnum(GROUP_TYPE_KEYS),
  season: optionalEnum(SEASON_KEYS),
  max_days: optionalInt(1, 60),
  max_price: optionalInt(1, 100000),
  participants: optionalInt(1, 2000),
  sort: z.preprocess((v) => (v === "" ? undefined : v), z.enum(SORT_KEYS).default("relevance")),
});
export type CatalogFilters = z.infer<typeof catalogFiltersSchema>;

/* ------------------------------------------------------------------ */
/* AI interpretation                                                   */
/* ------------------------------------------------------------------ */

export const INTERPRETABLE_FIELDS = [
  "group_type", "participants", "origin", "destination_region", "destination",
  "duration_days", "season", "budget_max", "interests",
] as const;
export type InterpretableField = (typeof INTERPRETABLE_FIELDS)[number];

/**
 * Shape the language model must return. Mirrors SearchCriteria but uses
 * nulls (required by strict JSON schema mode) instead of optional fields.
 */
export const aiInterpretationSchema = z.object({
  group_type: z.enum(GROUP_TYPE_KEYS).nullable(),
  participants: z.number().int().min(1).max(2000).nullable(),
  origin: z.string().max(80).nullable(),
  destination_region: z.enum(REGION_KEYS).nullable(),
  destination: z.string().max(80).nullable(),
  duration_days: z.number().int().min(1).max(60).nullable(),
  season: z.enum(SEASON_KEYS).nullable(),
  budget_max: z.number().int().min(1).max(100000).nullable(),
  interests: z.array(z.enum(INTEREST_KEYS)).max(9),
  special_needs: z.array(z.enum(SPECIAL_NEED_KEYS)).max(4),
  keywords: z.string().max(300).nullable(),
  clarification_questions: z.array(z.string().max(200)).max(3),
});
export type AiInterpretation = z.infer<typeof aiInterpretationSchema>;

export const naturalQuerySchema = z
  .string()
  .transform((s) => s.replace(/[\u0000-\u001F\u007F]/g, " ").trim())
  .pipe(z.string().min(8, "Cuéntanos un poco más sobre vuestro viaje").max(1000, "Máximo 1000 caracteres"));

/* ------------------------------------------------------------------ */
/* Inquiries                                                           */
/* ------------------------------------------------------------------ */

export const inquiryInputSchema = z.object({
  contact_name: cleanText(120).pipe(z.string().min(2, "Indica tu nombre")),
  email: z.preprocess((v) => (typeof v === "string" ? v.trim().toLowerCase() : v), z.email("Introduce un email válido").max(160)),
  phone: z.preprocess(
    (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
    z.string().trim().regex(/^[+()\d\s.-]{6,25}$/, "Introduce un teléfono válido").optional(),
  ),
  organization: optionalText(160),
  group_type: optionalEnum(GROUP_TYPE_KEYS),
  participants: optionalInt(1, 2000),
  origin: optionalText(80),
  requested_trip_id: z.preprocess((v) => (v === "" ? undefined : v), z.uuid().optional()),
  budget: optionalInt(1, 100000),
  preferred_dates: optionalText(160),
  comments: optionalText(2000),
  source: z.enum(INQUIRY_SOURCE_KEYS).default("quote"),
  privacy_accepted: z.preprocess(
    (v) => v === true || v === "on" || v === "true",
    z.literal(true, { error: "Debes aceptar la política de privacidad" }),
  ),
});
export type InquiryInput = z.infer<typeof inquiryInputSchema>;

export const inquiryStatusUpdateSchema = z.object({
  id: z.uuid(),
  status: z.enum(INQUIRY_STATUS_KEYS),
  internal_notes: optionalText(2000),
});

/* ------------------------------------------------------------------ */
/* Admin: catalog                                                      */
/* ------------------------------------------------------------------ */

const isoDate = z.preprocess(
  (v) => (v === "" ? null : v),
  z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha AAAA-MM-DD").nullable(),
);

const urlString = z.url("URL no válida").refine((u) => /^https:\/\//.test(u), "Usa una URL https");

export const supplementSchema = z.object({
  name: cleanText(120).pipe(z.string().min(1, "Nombre obligatorio")),
  amount: z.coerce.number().min(0).max(100000),
  per: z.enum(["person", "group"]),
  optional: z.boolean(),
});

export const pricingRuleInputSchema = z
  .object({
    season: z.enum(PRICING_SEASON_KEYS),
    participant_min: z.coerce.number().int().min(1).max(2000),
    participant_max: z.coerce.number().int().min(1).max(2000),
    price_per_person: z.coerce.number().min(0).max(100000),
    supplements: z.array(supplementSchema).max(20).default([]),
    validity_start: isoDate.default(null),
    validity_end: isoDate.default(null),
    conditions: optionalText(1000).transform((v) => v ?? null),
  })
  .refine((r) => r.participant_max >= r.participant_min, {
    message: "El máximo de participantes debe ser ≥ mínimo",
    path: ["participant_max"],
  })
  .refine((r) => !r.validity_start || !r.validity_end || r.validity_end >= r.validity_start, {
    message: "La fecha final debe ser posterior a la inicial",
    path: ["validity_end"],
  });
export type PricingRuleInput = z.infer<typeof pricingRuleInputSchema>;

const nullableText = (max: number) => optionalText(max).transform((v) => v ?? null);

export const tripInputSchema = z
  .object({
    id: z.uuid().optional(),
    name: cleanText(160).pipe(z.string().min(3, "Nombre demasiado corto")),
    slug: z
      .string()
      .trim()
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Solo minúsculas, números y guiones")
      .max(80),
    short_description: cleanText(280).pipe(z.string().min(10, "Añade una descripción breve")),
    description: cleanText(8000).pipe(z.string().min(20, "Añade una descripción")),
    destination_id: z.uuid("Selecciona un destino"),
    category_id: z.uuid("Selecciona una categoría"),
    duration_days: z.coerce.number().int().min(1).max(60),
    interests: enumList(INTEREST_KEYS).default([]),
    recommended_group_types: enumList(GROUP_TYPE_KEYS).pipe(z.array(z.enum(GROUP_TYPE_KEYS)).min(1, "Selecciona al menos un tipo de grupo")),
    min_participants: z.coerce.number().int().min(1).max(2000),
    max_participants: z.coerce.number().int().min(1).max(2000),
    seasons: enumList(SEASON_KEYS).default([]),
    departure_cities: z.array(cleanText(80)).max(60).default([]),
    main_image: z.preprocess((v) => (v === "" ? null : v), urlString.nullable()).default(null),
    gallery: z.array(urlString).max(20).default([]),
    itinerary: z
      .array(
        z.object({
          day: z.coerce.number().int().min(1).max(60),
          title: cleanText(160).pipe(z.string().min(1, "Título obligatorio")),
          description: cleanText(2000).default(""),
        }),
      )
      .max(60)
      .default([]),
    conditions: nullableText(4000),
    tags: z.array(cleanText(40)).max(20).default([]),
    publication_status: z.enum(PUBLICATION_STATUS_KEYS).default("draft"),
    data_status: z.enum(DATA_STATUS_KEYS).default("pending"),
    source_type: z.enum(SOURCE_TYPE_KEYS).default("own"),
    provider_id: z.preprocess((v) => (v === "" ? null : v), z.uuid().nullable()).default(null),
    activities: z
      .array(
        z.object({
          name: cleanText(160).pipe(z.string().min(1, "Nombre obligatorio")),
          description: nullableText(1000),
          category: z.preprocess((v) => (v === "" ? null : v), z.enum(INTEREST_KEYS).nullable()).default(null),
        }),
      )
      .max(50)
      .default([]),
    accommodations: z
      .array(
        z.object({
          name: cleanText(160).pipe(z.string().min(1, "Nombre obligatorio")),
          accommodation_type: z.enum(ACCOMMODATION_TYPE_KEYS),
          capacity: z.preprocess((v) => (v === "" || v === undefined ? null : v), z.coerce.number().int().min(1).max(5000).nullable()),
          features: z.array(cleanText(80)).max(30).default([]),
        }),
      )
      .max(10)
      .default([]),
    transports: z
      .array(
        z.object({
          transport_type: z.enum(TRANSPORT_TYPE_KEYS),
          origin: nullableText(120),
          destination: nullableText(120),
          details: nullableText(1000),
        }),
      )
      .max(20)
      .default([]),
    services: z
      .array(
        z.object({
          name: cleanText(160).pipe(z.string().min(1, "Nombre obligatorio")),
          description: nullableText(1000),
          service_type: z.enum(SERVICE_TYPE_KEYS),
          included: z.boolean(),
        }),
      )
      .max(50)
      .default([]),
    pricing_rules: z.array(pricingRuleInputSchema).max(30).default([]),
  })
  .refine((t) => t.max_participants >= t.min_participants, {
    message: "El máximo de participantes debe ser ≥ mínimo",
    path: ["max_participants"],
  })
  .refine((t) => t.source_type === "own" || t.provider_id !== null, {
    message: "Los viajes de terceros requieren un proveedor",
    path: ["provider_id"],
  });
export type TripInput = z.infer<typeof tripInputSchema>;

export const destinationInputSchema = z.object({
  id: z.uuid().optional(),
  country: cleanText(80).pipe(z.string().min(2, "País obligatorio")),
  city: cleanText(80).pipe(z.string().min(2, "Ciudad obligatoria")),
  region: z.enum(REGION_KEYS),
  description: nullableText(2000),
  latitude: z.preprocess((v) => (v === "" || v === undefined ? null : Number(v)), z.number().min(-90).max(90).nullable()),
  longitude: z.preprocess((v) => (v === "" || v === undefined ? null : Number(v)), z.number().min(-180).max(180).nullable()),
  images: z.array(urlString).max(20).default([]),
});
export type DestinationInput = z.infer<typeof destinationInputSchema>;

export const loginSchema = z.object({
  email: z.email("Email no válido"),
  password: z.string().min(6, "Contraseña demasiado corta").max(200),
});

/** Field errors keyed by dotted path, for form rendering. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_form";
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}
