import { PUBLICATION_STATUS_KEYS, type PublicationStatus } from "@/lib/domain/constants";
import {
  destinationInputSchema, fieldErrors, inquiryStatusUpdateSchema, marginSettingsInputSchema, providerInputSchema,
  tripInputSchema, type TripInput,
} from "@/lib/domain/schemas";
import type { Category, Destination, SessionUser } from "@/lib/domain/types";
import { RepositoryError, type NewPriceHistoryEntry, type TripRepository } from "@/lib/data/repository";
import { MAX_FEED_BYTES, feedOfferSchema, offerFeedSchema, type FeedOffer } from "@/lib/providers/feed-format";
import { normalizeText, slugify } from "@/lib/utils";
import type { ActionState } from "./action-state";
import { historyForSave, priceTripInput, repriceRules } from "./offer-pricing";

export class ForbiddenError extends Error {
  constructor() {
    super("No tienes permisos para realizar esta acción");
    this.name = "ForbiddenError";
  }
}

/** Every admin service starts here: authorisation is checked server-side. */
export function ensureAdmin(user: SessionUser | null): asserts user is SessionUser {
  if (!user || user.role !== "admin") throw new ForbiddenError();
}

function repoError(e: unknown): ActionState<never> {
  if (e instanceof RepositoryError) return { status: "error", message: e.message };
  console.error("[admin]", e);
  return { status: "error", message: "Ha ocurrido un error inesperado" };
}

/**
 * Prices a validated offer with the current margin, stores it and records
 * the price history. Shared by the editor and the provider import.
 */
async function storeOffer(repo: TripRepository, input: TripInput, reason?: "import"): Promise<{ id: string; slug: string }> {
  const margin = await repo.getMarginSettings();
  const previous = input.id ? await repo.getTripById(input.id) : null;
  const record = priceTripInput(input, margin);
  const saved = await repo.saveTrip(record);
  await repo.appendPriceHistory(historyForSave(saved.id, previous, record, reason));
  return saved;
}

export async function saveTrip(user: SessionUser | null, repo: TripRepository, payload: unknown): Promise<ActionState<{ id: string; slug: string }>> {
  ensureAdmin(user);
  const parsed = tripInputSchema.safeParse(payload);
  if (!parsed.success) return { status: "error", message: "Revisa los campos marcados", fieldErrors: fieldErrors(parsed.error) };
  try {
    const saved = await storeOffer(repo, parsed.data);
    return { status: "success", message: "Oferta guardada", data: saved };
  } catch (e) {
    return repoError(e);
  }
}

export async function setTripStatus(user: SessionUser | null, repo: TripRepository, id: string, status: string): Promise<ActionState> {
  ensureAdmin(user);
  if (!(PUBLICATION_STATUS_KEYS as readonly string[]).includes(status)) return { status: "error", message: "Estado no válido" };
  try {
    await repo.setTripStatus(id, status as PublicationStatus);
    return { status: "success", message: "Estado actualizado" };
  } catch (e) {
    return repoError(e);
  }
}

export async function saveDestination(user: SessionUser | null, repo: TripRepository, payload: unknown): Promise<ActionState<{ id: string }>> {
  ensureAdmin(user);
  const parsed = destinationInputSchema.safeParse(payload);
  if (!parsed.success) return { status: "error", message: "Revisa los campos marcados", fieldErrors: fieldErrors(parsed.error) };
  try {
    return { status: "success", message: "Destino guardado", data: await repo.saveDestination(parsed.data) };
  } catch (e) {
    return repoError(e);
  }
}

export async function deleteDestination(user: SessionUser | null, repo: TripRepository, id: string): Promise<ActionState> {
  ensureAdmin(user);
  try {
    await repo.deleteDestination(id);
    return { status: "success", message: "Destino eliminado" };
  } catch (e) {
    return repoError(e);
  }
}

export async function updateInquiry(user: SessionUser | null, repo: TripRepository, payload: unknown): Promise<ActionState> {
  ensureAdmin(user);
  const parsed = inquiryStatusUpdateSchema.safeParse(payload);
  if (!parsed.success) return { status: "error", message: "Datos no válidos", fieldErrors: fieldErrors(parsed.error) };
  try {
    await repo.updateInquiry(parsed.data.id, { status: parsed.data.status, internal_notes: parsed.data.internal_notes ?? null });
    return { status: "success", message: "Solicitud actualizada" };
  } catch (e) {
    return repoError(e);
  }
}

/* ------------------------------------------------------------------ */
/* Providers                                                           */
/* ------------------------------------------------------------------ */

export async function saveProvider(user: SessionUser | null, repo: TripRepository, payload: unknown): Promise<ActionState<{ id: string }>> {
  ensureAdmin(user);
  const parsed = providerInputSchema.safeParse(payload);
  if (!parsed.success) return { status: "error", message: "Revisa los campos marcados", fieldErrors: fieldErrors(parsed.error) };
  try {
    return { status: "success", message: "Proveedor guardado", data: await repo.saveProvider(parsed.data) };
  } catch (e) {
    return repoError(e);
  }
}

/* ------------------------------------------------------------------ */
/* Margins                                                             */
/* ------------------------------------------------------------------ */

/**
 * Saves the margin settings and re-prices every tariff from its stored
 * cost, so public prices always reflect the configured margin.
 */
export async function updateMarginSettings(
  user: SessionUser | null,
  repo: TripRepository,
  payload: unknown,
): Promise<ActionState<{ repriced: number }>> {
  ensureAdmin(user);
  const parsed = marginSettingsInputSchema.safeParse(payload);
  if (!parsed.success) return { status: "error", message: "Revisa los campos marcados", fieldErrors: fieldErrors(parsed.error) };
  try {
    const trips = await repo.listAllTrips();
    const repriced = repriceRules(trips.flatMap((t) => t.pricing_rules), parsed.data);
    await repo.applyMarginSettings(parsed.data, repriced.map(({ id, price_per_person, supplements, cost }) => ({ id, price_per_person, supplements, cost })));
    const history: NewPriceHistoryEntry[] = repriced
      .filter((r) => r.price_per_person !== r.previous_price)
      .map((r) => ({
        trip_id: r.trip_id,
        season: r.rule.season,
        participant_min: r.rule.participant_min,
        participant_max: r.rule.participant_max,
        cost_per_person: r.package_cost,
        final_price_per_person: r.price_per_person,
        margin_percent: parsed.data.margin_percent,
        margin_cap_per_person: parsed.data.margin_cap_per_person,
        reason: "margin_change",
        price_checked_at: trips.find((t) => t.id === r.trip_id)?.price_checked_at ?? null,
      }));
    await repo.appendPriceHistory(history);
    const changed = history.length;
    return {
      status: "success",
      message: changed ? `Margen guardado. ${changed} tarifas actualizadas.` : "Margen guardado. Ningún precio ha cambiado.",
      data: { repriced: changed },
    };
  } catch (e) {
    return repoError(e);
  }
}

/* ------------------------------------------------------------------ */
/* Provider feed import                                                */
/* ------------------------------------------------------------------ */

export interface ImportReport {
  created: number;
  updated: number;
  errors: Array<{ ref: string; message: string }>;
}

function feedOfferToInput(
  offer: FeedOffer,
  ctx: { providerId: string; destinations: Destination[]; categories: Category[]; existing: { id: string; slug: string; publication_status: TripInput["publication_status"] } | null },
): { input?: unknown; error?: string } {
  const city = normalizeText(offer.destination.city);
  const country = normalizeText(offer.destination.country);
  const destination = ctx.destinations.find((d) => normalizeText(d.city) === city && normalizeText(d.country) === country);
  if (!destination) return { error: `El destino «${offer.destination.city} (${offer.destination.country})» no existe: créalo antes de importar` };
  const category = ctx.categories.find((c) => c.slug === offer.category);
  if (!category) return { error: `Categoría desconocida: ${offer.category}` };
  const slug = ctx.existing?.slug ?? `${slugify(offer.name).slice(0, 50)}-${slugify(offer.external_ref).slice(0, 25)}`.replace(/-+$/, "");
  return {
    input: {
      id: ctx.existing?.id,
      name: offer.name,
      slug,
      short_description: offer.short_description,
      description: offer.description,
      destination_id: destination.id,
      category_id: category.id,
      duration_days: offer.duration_days,
      interests: offer.interests.filter((i) => i !== offer.category),
      recommended_group_types: offer.group_types,
      min_participants: offer.min_participants,
      max_participants: offer.max_participants,
      seasons: offer.seasons,
      departure_cities: offer.departure_cities,
      main_image: offer.images[0] ?? null,
      gallery: offer.images.slice(1),
      itinerary: offer.itinerary.map((d, i) => ({ day: i + 1, title: d.title, description: d.description })),
      conditions: offer.conditions,
      tags: [],
      // Imported offers are never published automatically: an admin reviews them first.
      publication_status: ctx.existing?.publication_status ?? "draft",
      data_status: "pending",
      source_type: "third_party",
      provider_id: ctx.providerId,
      external_ref: offer.external_ref,
      meal_plan: offer.meal_plan,
      accommodation_level: offer.accommodation_level,
      availability_status: offer.availability.status,
      available_places: offer.availability.places,
      price_checked_at: offer.price_checked_at,
      activities: offer.activities.map((a) => ({ name: a.name, description: a.description, category: null })),
      accommodations: offer.accommodations.map((a) => ({ name: a.name, accommodation_type: a.type, capacity: a.capacity, features: a.features })),
      transports: offer.transports.map((t) => ({ transport_type: t.type, origin: t.origin, destination: t.destination, details: t.details })),
      services: [
        ...offer.included.map((name) => ({ name, description: null, service_type: "other", included: true })),
        ...offer.excluded.map((name) => ({ name, description: null, service_type: "other", included: false })),
      ],
      pricing_rules: offer.tariffs.map((t) => ({
        season: t.season,
        participant_min: t.participant_min,
        participant_max: t.participant_max,
        cost_per_person: t.cost_per_person,
        supplements: t.supplements,
        validity_start: t.valid_from,
        validity_end: t.valid_until,
        conditions: t.conditions ?? "",
      })),
    },
  };
}

/**
 * Imports offers from a provider feed (tripclass.offers.v1). Only for
 * providers with an agreement in force. Offers are matched by the
 * provider's reference: new ones are created as drafts, existing ones are
 * updated (keeping their publication status) and every price change is
 * recorded in the history.
 */
export async function importProviderOffers(
  user: SessionUser | null,
  repo: TripRepository,
  providerId: string,
  rawFeed: string,
): Promise<ActionState<ImportReport>> {
  ensureAdmin(user);
  const providers = await repo.listProviders();
  const provider = providers.find((p) => p.id === providerId);
  if (!provider) return { status: "error", message: "Proveedor no encontrado" };
  if (!provider.active || provider.agreement_status !== "active") {
    return { status: "error", message: "Este proveedor no tiene un acuerdo vigente: no se pueden importar sus ofertas" };
  }
  if (new TextEncoder().encode(rawFeed).length > MAX_FEED_BYTES) return { status: "error", message: "El feed supera el tamaño máximo (1 MB)" };

  let json: unknown;
  try {
    json = JSON.parse(rawFeed);
  } catch {
    return { status: "error", message: "El contenido no es un JSON válido" };
  }
  const feed = offerFeedSchema.safeParse(json);
  if (!feed.success) return { status: "error", message: feed.error.issues[0]?.message ?? "Feed no válido" };

  const [destinations, categories, allTrips] = await Promise.all([repo.listDestinations(), repo.listCategories(), repo.listAllTrips()]);
  const report: ImportReport = { created: 0, updated: 0, errors: [] };

  for (const [index, raw] of feed.data.offers.entries()) {
    const ref = typeof raw === "object" && raw && "external_ref" in raw ? String((raw as { external_ref: unknown }).external_ref) : `#${index + 1}`;
    const offer = feedOfferSchema.safeParse(raw);
    if (!offer.success) {
      const issue = offer.error.issues[0];
      report.errors.push({ ref, message: `${issue?.path.join(".") || "oferta"}: ${issue?.message ?? "no válida"}` });
      continue;
    }
    const existingId = await repo.findTripIdByExternalRef(providerId, offer.data.external_ref);
    const existing = existingId ? (allTrips.find((t) => t.id === existingId) ?? null) : null;
    const mapped = feedOfferToInput(offer.data, {
      providerId, destinations, categories,
      existing: existing ? { id: existing.id, slug: existing.slug, publication_status: existing.publication_status } : null,
    });
    if (mapped.error) {
      report.errors.push({ ref, message: mapped.error });
      continue;
    }
    const parsed = tripInputSchema.safeParse(mapped.input);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      report.errors.push({ ref, message: `${issue?.path.join(".") || "oferta"}: ${issue?.message ?? "no válida"}` });
      continue;
    }
    try {
      await storeOffer(repo, parsed.data, "import");
      if (existing) report.updated++;
      else report.created++;
    } catch (e) {
      report.errors.push({ ref, message: e instanceof RepositoryError ? e.message : "Error al guardar" });
    }
  }

  const total = report.created + report.updated;
  return {
    status: total > 0 || report.errors.length === 0 ? "success" : "error",
    message: `Importación terminada: ${report.created} nuevas, ${report.updated} actualizadas, ${report.errors.length} con errores.`,
    data: report,
  };
}
