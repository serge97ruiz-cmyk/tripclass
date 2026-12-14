import "server-only";
import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { INQUIRY_STATUS_KEYS, PUBLICATION_STATUS_KEYS, type InquiryStatus, type PublicationStatus } from "@/lib/domain/constants";
import type { DestinationInput, InquiryInput, ProviderInput } from "@/lib/domain/schemas";
import type {
  Category, Destination, Inquiry, InquiryWithTrip, MarginSettings, PriceHistoryEntry, PricingCost, Provider, TripDetail, TripSummary,
} from "@/lib/domain/types";
import { DEFAULT_MARGIN } from "@/lib/pricing/margin";
import {
  RepositoryError, type CatalogStats, type NewPriceHistoryEntry, type PricedRuleRecord, type TripRecord, type TripRepository,
} from "./repository";

const CHILDREN = "activities(*), accommodations(*), transports(*), services(*)";
/** Public select: tariffs WITHOUT costs (the cost table is admin-only anyway). */
const PUBLIC_SELECT = `*, destination:destinations(*), category:categories(*), pricing_rules(*), ${CHILDREN}`;
/** Admin select: tariffs with their provider cost. */
const ADMIN_SELECT = `*, destination:destinations(*), category:categories(*), pricing_rules(*, cost:pricing_rule_costs(*)), ${CHILDREN}`;
const DESTINATION_COLUMNS = "id, country, city, region, area, description, latitude, longitude, images";

interface PgError { code?: string; message: string }

function fail(error: PgError, context: string): never {
  switch (error.code) {
    case "23505": throw new RepositoryError(`${context}: ya existe un registro con esos datos`, "conflict");
    case "23503": throw new RepositoryError(`${context}: hay registros relacionados`, "conflict");
    case "42501": throw new RepositoryError(`${context}: permiso denegado`, "forbidden");
    case "PGRST116": throw new RepositoryError(`${context}: no encontrado`, "not_found");
    case "23514":
    case "22P02": throw new RepositoryError(`${context}: datos no válidos`, "validation");
    default:
      console.error(`[supabase] ${context}`, error);
      throw new RepositoryError(`${context}: error de base de datos`, "unavailable");
  }
}

/** Sort child collections deterministically (PostgREST does not guarantee order). */
function byPosition<T>(rows: T[] | undefined): T[] {
  return [...(rows ?? [])].sort((a, b) => ((a as { position?: number }).position ?? 0) - ((b as { position?: number }).position ?? 0));
}

function normalizeCost(c: unknown): PricingCost | null | undefined {
  const raw = (Array.isArray(c) ? c[0] : c) as (PricingCost & { rule_id?: string }) | null | undefined;
  if (raw === undefined) return undefined;
  if (!raw) return null;
  return {
    cost_per_person: Number(raw.cost_per_person),
    cost_supplements: raw.cost_supplements ?? [],
    margin_percent: Number(raw.margin_percent),
    margin_cap_per_person: Number(raw.margin_cap_per_person),
    priced_at: raw.priced_at,
  };
}

function normalizeTrip<T extends TripSummary>(row: T): T {
  row.pricing_rules = [...(row.pricing_rules ?? [])]
    .map((r) => {
      const cost = normalizeCost((r as { cost?: unknown }).cost);
      const { cost: _c, ...rest } = r;
      return { ...rest, price_per_person: Number(r.price_per_person), ...(cost !== undefined ? { cost } : {}) };
    })
    .sort((a, b) => a.price_per_person - b.price_per_person);
  row.itinerary = [...(row.itinerary ?? [])].sort((a, b) => a.day - b.day);
  const detail = row as unknown as Partial<TripDetail>;
  if (detail.activities) detail.activities = byPosition(detail.activities);
  if (detail.accommodations) detail.accommodations = byPosition(detail.accommodations);
  if (detail.transports) detail.transports = byPosition(detail.transports);
  if (detail.services) detail.services = byPosition(detail.services);
  return row;
}

/**
 * Supabase/PostgreSQL implementation. Every call uses the request-scoped
 * client, so the database enforces permissions through RLS (see
 * supabase/migrations). Multi-table writes go through SQL functions to keep
 * them transactional.
 */
export class SupabaseRepository implements TripRepository {
  readonly kind = "supabase" as const;
  constructor(private readonly db: SupabaseClient) {}

  async listPublishedTrips(): Promise<TripSummary[]> {
    const { data, error } = await this.db.from("trips").select(PUBLIC_SELECT).eq("publication_status", "published").order("name");
    if (error) fail(error, "Listado de viajes");
    return (data as TripSummary[]).map(normalizeTrip);
  }

  async getPublishedTripBySlug(slug: string): Promise<TripDetail | null> {
    const { data, error } = await this.db.from("trips").select(PUBLIC_SELECT).eq("slug", slug).eq("publication_status", "published").maybeSingle();
    if (error) fail(error, "Ficha de viaje");
    return data ? normalizeTrip(data as TripDetail) : null;
  }

  async getPublishedTripsByIds(ids: string[]): Promise<TripDetail[]> {
    if (!ids.length) return [];
    const { data, error } = await this.db.from("trips").select(PUBLIC_SELECT).in("id", ids).eq("publication_status", "published");
    if (error) fail(error, "Comparador");
    const rows = (data as TripDetail[]).map(normalizeTrip);
    return ids.map((id) => rows.find((r) => r.id === id)).filter((r): r is TripDetail => Boolean(r));
  }

  async listCategories(): Promise<Category[]> {
    const { data, error } = await this.db.from("categories").select("id, slug, name, description, icon").order("sort_order");
    if (error) fail(error, "Categorías");
    return data as Category[];
  }

  async listDestinations(): Promise<Destination[]> {
    const { data, error } = await this.db.from("destinations").select(DESTINATION_COLUMNS).order("city");
    if (error) fail(error, "Destinos");
    return data as Destination[];
  }

  async createInquiry(input: Omit<InquiryInput, "privacy_accepted">): Promise<{ id: string }> {
    // Public users can INSERT but not SELECT inquiries (RLS), so the id is
    // generated here instead of being read back.
    const id = randomUUID();
    const { error } = await this.db.from("inquiries").insert({
      id,
      contact_name: input.contact_name,
      email: input.email,
      phone: input.phone ?? null,
      organization: input.organization ?? null,
      group_type: input.group_type ?? null,
      participants: input.participants ?? null,
      origin: input.origin ?? null,
      requested_trip_id: input.requested_trip_id ?? null,
      budget: input.budget ?? null,
      preferred_dates: input.preferred_dates ?? null,
      comments: input.comments ?? null,
      source: input.source,
      privacy_accepted: true,
    });
    if (error) fail(error, "Solicitud");
    return { id };
  }

  async listAllTrips(): Promise<TripSummary[]> {
    const { data, error } = await this.db.from("trips").select(ADMIN_SELECT).order("updated_at", { ascending: false });
    if (error) fail(error, "Listado de viajes (admin)");
    return (data as TripSummary[]).map(normalizeTrip);
  }

  async getTripById(id: string): Promise<TripDetail | null> {
    const { data, error } = await this.db.from("trips").select(ADMIN_SELECT).eq("id", id).maybeSingle();
    if (error) fail(error, "Viaje");
    return data ? normalizeTrip(data as TripDetail) : null;
  }

  async findTripIdByExternalRef(providerId: string, externalRef: string): Promise<string | null> {
    const { data, error } = await this.db.from("trips").select("id").eq("provider_id", providerId).eq("external_ref", externalRef).maybeSingle();
    if (error) fail(error, "Referencia de proveedor");
    return (data as { id: string } | null)?.id ?? null;
  }

  async saveTrip(input: TripRecord): Promise<{ id: string; slug: string }> {
    const payload = { ...input, price_checked_at: input.price_checked_at ? `${input.price_checked_at}T00:00:00Z` : null };
    const { data, error } = await this.db.rpc("admin_save_trip", { payload });
    if (error) fail(error, "Guardar viaje");
    const row = (Array.isArray(data) ? data[0] : data) as { id: string; slug: string };
    return row;
  }

  async setTripStatus(id: string, status: PublicationStatus): Promise<void> {
    const { error, count } = await this.db.from("trips").update({ publication_status: status }, { count: "exact" }).eq("id", id);
    if (error) fail(error, "Estado del viaje");
    if (!count) throw new RepositoryError("Viaje no encontrado o sin permisos", "not_found");
  }

  async saveDestination(input: DestinationInput): Promise<{ id: string }> {
    const { id, ...values } = input;
    if (id) {
      const { error } = await this.db.from("destinations").update(values).eq("id", id);
      if (error) fail(error, "Destino");
      return { id };
    }
    const { data, error } = await this.db.from("destinations").insert(values).select("id").single();
    if (error) fail(error, "Destino");
    return { id: (data as { id: string }).id };
  }

  async deleteDestination(id: string): Promise<void> {
    const { error } = await this.db.from("destinations").delete().eq("id", id);
    if (error) fail(error, "Eliminar destino");
  }

  async listInquiries(filter?: { status?: InquiryStatus }): Promise<InquiryWithTrip[]> {
    let q = this.db.from("inquiries").select("*, requested_trip:trips(id, name, slug)").order("created_at", { ascending: false }).limit(500);
    if (filter?.status) q = q.eq("status", filter.status);
    const { data, error } = await q;
    if (error) fail(error, "Solicitudes");
    return data as InquiryWithTrip[];
  }

  async updateInquiry(id: string, patch: { status: InquiryStatus; internal_notes?: string | null }): Promise<Inquiry> {
    const { data, error } = await this.db.from("inquiries").update(patch).eq("id", id).select("*").single();
    if (error) fail(error, "Actualizar solicitud");
    return data as Inquiry;
  }

  async getStats(today: string): Promise<CatalogStats> {
    const [trips, inquiries, destinations] = await Promise.all([
      this.db.from("trips").select("publication_status"),
      this.db.from("inquiries").select("status, created_at"),
      this.db.from("destinations").select("id", { count: "exact", head: true }),
    ]);
    if (trips.error) fail(trips.error, "Estadísticas");
    if (inquiries.error) fail(inquiries.error, "Estadísticas");
    if (destinations.error) fail(destinations.error, "Estadísticas");
    const tripsByStatus = Object.fromEntries(PUBLICATION_STATUS_KEYS.map((k) => [k, 0])) as Record<PublicationStatus, number>;
    for (const t of trips.data as Array<{ publication_status: PublicationStatus }>) tripsByStatus[t.publication_status]++;
    const inquiriesByStatus = Object.fromEntries(INQUIRY_STATUS_KEYS.map((k) => [k, 0])) as Record<InquiryStatus, number>;
    const since = new Date(new Date(today).getTime() - 30 * 86400000).toISOString();
    let recent = 0;
    for (const i of inquiries.data as Array<{ status: InquiryStatus; created_at: string }>) {
      inquiriesByStatus[i.status]++;
      if (i.created_at >= since) recent++;
    }
    return { tripsByStatus, inquiriesByStatus, inquiriesLast30Days: recent, destinations: destinations.count ?? 0 };
  }

  async listProviders(): Promise<Provider[]> {
    const { data, error } = await this.db.from("providers").select("*").order("name");
    if (error) fail(error, "Proveedores");
    return data as Provider[];
  }

  async saveProvider(input: ProviderInput): Promise<{ id: string }> {
    const { id, ...values } = input;
    if (id) {
      const { error } = await this.db.from("providers").update(values).eq("id", id);
      if (error) fail(error, "Proveedor");
      return { id };
    }
    const { data, error } = await this.db.from("providers").insert(values).select("id").single();
    if (error) fail(error, "Proveedor");
    return { id: (data as { id: string }).id };
  }

  async getMarginSettings(): Promise<MarginSettings> {
    const { data, error } = await this.db.from("margin_settings").select("margin_percent, margin_cap_per_person, updated_at").maybeSingle();
    if (error) fail(error, "Márgenes");
    if (!data) return { ...DEFAULT_MARGIN, updated_at: null };
    const row = data as { margin_percent: number | string; margin_cap_per_person: number | string; updated_at: string };
    return { margin_percent: Number(row.margin_percent), margin_cap_per_person: Number(row.margin_cap_per_person), updated_at: row.updated_at };
  }

  async applyMarginSettings(
    settings: Pick<MarginSettings, "margin_percent" | "margin_cap_per_person">,
    rules: Array<Pick<PricedRuleRecord, "id" | "price_per_person" | "supplements" | "cost">>,
  ): Promise<void> {
    const { error } = await this.db.rpc("admin_apply_margin", { p_settings: settings, p_rules: rules });
    if (error) fail(error, "Aplicar márgenes");
  }

  async listPriceHistory(filter?: { trip_id?: string; limit?: number }): Promise<PriceHistoryEntry[]> {
    let q = this.db.from("offer_price_history").select("*, trip:trips(name)").order("recorded_at", { ascending: false }).limit(filter?.limit ?? 500);
    if (filter?.trip_id) q = q.eq("trip_id", filter.trip_id);
    const { data, error } = await q;
    if (error) fail(error, "Historial de precios");
    return (data as Array<PriceHistoryEntry & { trip: { name: string } | null }>).map(({ trip, ...h }) => ({
      ...h,
      cost_per_person: Number(h.cost_per_person),
      final_price_per_person: Number(h.final_price_per_person),
      margin_percent: Number(h.margin_percent),
      margin_cap_per_person: Number(h.margin_cap_per_person),
      trip_name: trip?.name ?? "Oferta eliminada",
    }));
  }

  async appendPriceHistory(entries: NewPriceHistoryEntry[]): Promise<void> {
    if (!entries.length) return;
    const { error } = await this.db.from("offer_price_history").insert(entries);
    if (error) fail(error, "Historial de precios");
  }
}
