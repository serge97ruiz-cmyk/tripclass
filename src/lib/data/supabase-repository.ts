import "server-only";
import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { INQUIRY_STATUS_KEYS, PUBLICATION_STATUS_KEYS, type InquiryStatus, type PublicationStatus } from "@/lib/domain/constants";
import type { DestinationInput, InquiryInput, TripInput } from "@/lib/domain/schemas";
import type { Category, Destination, Inquiry, InquiryWithTrip, TripDetail, TripSummary } from "@/lib/domain/types";
import { RepositoryError, type CatalogStats, type TripRepository } from "./repository";

const SUMMARY_SELECT = "*, destination:destinations(*), category:categories(*), pricing_rules(*)";
const DETAIL_SELECT = `${SUMMARY_SELECT}, activities(*), accommodations(*), transports(*), services(*)`;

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

function normalizeTrip<T extends TripSummary>(row: T): T {
  row.pricing_rules = [...(row.pricing_rules ?? [])]
    .map((r) => ({ ...r, price_per_person: Number(r.price_per_person) }))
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
    const { data, error } = await this.db.from("trips").select(SUMMARY_SELECT).eq("publication_status", "published").order("name");
    if (error) fail(error, "Listado de viajes");
    return (data as TripSummary[]).map(normalizeTrip);
  }

  async getPublishedTripBySlug(slug: string): Promise<TripDetail | null> {
    const { data, error } = await this.db.from("trips").select(DETAIL_SELECT).eq("slug", slug).eq("publication_status", "published").maybeSingle();
    if (error) fail(error, "Ficha de viaje");
    return data ? normalizeTrip(data as TripDetail) : null;
  }

  async getPublishedTripsByIds(ids: string[]): Promise<TripDetail[]> {
    if (!ids.length) return [];
    const { data, error } = await this.db.from("trips").select(DETAIL_SELECT).in("id", ids).eq("publication_status", "published");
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
    const { data, error } = await this.db.from("destinations").select("id, country, city, region, description, latitude, longitude, images").order("city");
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
    const { data, error } = await this.db.from("trips").select(SUMMARY_SELECT).order("updated_at", { ascending: false });
    if (error) fail(error, "Listado de viajes (admin)");
    return (data as TripSummary[]).map(normalizeTrip);
  }

  async getTripById(id: string): Promise<TripDetail | null> {
    const { data, error } = await this.db.from("trips").select(DETAIL_SELECT).eq("id", id).maybeSingle();
    if (error) fail(error, "Viaje");
    return data ? normalizeTrip(data as TripDetail) : null;
  }

  async saveTrip(input: TripInput): Promise<{ id: string; slug: string }> {
    const { data, error } = await this.db.rpc("admin_save_trip", { payload: input });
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
}
