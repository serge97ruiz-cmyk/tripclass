import { randomUUID } from "node:crypto";
import { INQUIRY_STATUS_KEYS, PUBLICATION_STATUS_KEYS, type InquiryStatus, type PublicationStatus } from "@/lib/domain/constants";
import type { DestinationInput, InquiryInput, ProviderInput } from "@/lib/domain/schemas";
import type {
  Category, Destination, Inquiry, InquiryWithTrip, MarginSettings, PriceHistoryEntry, Provider, TripDetail, TripSummary,
} from "@/lib/domain/types";
import { DEFAULT_MARGIN } from "@/lib/pricing/margin";
import {
  RepositoryError, type CatalogStats, type NewPriceHistoryEntry, type PricedRuleRecord, type TripRecord, type TripRepository,
} from "./repository";
import { buildDemoInquiries, buildDemoPriceHistory, buildDemoTrips, DEMO_CATEGORIES, DEMO_DESTINATIONS, DEMO_PROVIDERS } from "./seed";

interface DemoStore {
  categories: Category[];
  destinations: Destination[];
  trips: TripDetail[];
  inquiries: Inquiry[];
  providers: Provider[];
  margin: MarginSettings;
  history: PriceHistoryEntry[];
}

function createStore(): DemoStore {
  const trips = buildDemoTrips();
  return {
    categories: structuredClone(DEMO_CATEGORIES),
    destinations: structuredClone(DEMO_DESTINATIONS),
    trips,
    inquiries: buildDemoInquiries(),
    providers: structuredClone(DEMO_PROVIDERS),
    margin: { ...DEFAULT_MARGIN, updated_at: null },
    history: buildDemoPriceHistory(trips),
  };
}

const globalForDemo = globalThis as unknown as { __tripclassDemoStore?: DemoStore };

/** Public copy: acquisition costs are internal and never leave the admin area. */
function toPublic(t: TripDetail): TripDetail {
  const copy = structuredClone(t);
  copy.pricing_rules = copy.pricing_rules.map(({ cost: _cost, ...r }) => r);
  return copy;
}

/**
 * In-memory repository used when Supabase is not configured. Data lives in
 * the server process: changes made from the admin panel are lost on restart.
 * Intended for local development, demos and automated tests.
 */
export class DemoRepository implements TripRepository {
  readonly kind = "demo" as const;
  private readonly store: DemoStore;

  constructor(store?: DemoStore) {
    if (store) this.store = store;
    else {
      globalForDemo.__tripclassDemoStore ??= createStore();
      this.store = globalForDemo.__tripclassDemoStore;
    }
  }

  static fresh(): DemoRepository {
    return new DemoRepository(createStore());
  }

  private withRelations(t: TripDetail): TripDetail {
    // Keep relations in sync if a destination was edited.
    const destination = this.store.destinations.find((d) => d.id === t.destination_id) ?? t.destination;
    const category = this.store.categories.find((c) => c.id === t.category_id) ?? t.category;
    return structuredClone({ ...t, destination, category });
  }

  async listPublishedTrips(): Promise<TripSummary[]> {
    return this.store.trips.filter((t) => t.publication_status === "published").map((t) => toPublic(this.withRelations(t)));
  }

  async getPublishedTripBySlug(slug: string): Promise<TripDetail | null> {
    const t = this.store.trips.find((x) => x.slug === slug && x.publication_status === "published");
    return t ? toPublic(this.withRelations(t)) : null;
  }

  async getPublishedTripsByIds(ids: string[]): Promise<TripDetail[]> {
    return ids
      .map((id) => this.store.trips.find((t) => t.id === id && t.publication_status === "published"))
      .filter((t): t is TripDetail => Boolean(t))
      .map((t) => toPublic(this.withRelations(t)));
  }

  async listCategories(): Promise<Category[]> {
    return structuredClone(this.store.categories);
  }

  async listDestinations(): Promise<Destination[]> {
    return structuredClone(this.store.destinations).sort((a, b) => a.city.localeCompare(b.city, "es"));
  }

  async createInquiry(input: Omit<InquiryInput, "privacy_accepted">): Promise<{ id: string }> {
    if (input.requested_trip_id && !this.store.trips.some((t) => t.id === input.requested_trip_id)) {
      throw new RepositoryError("El viaje solicitado no existe", "validation");
    }
    const now = new Date().toISOString();
    const inquiry: Inquiry = {
      id: randomUUID(),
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
      status: "new",
      internal_notes: null,
      created_at: now,
      updated_at: now,
    };
    this.store.inquiries.unshift(inquiry);
    return { id: inquiry.id };
  }

  async listAllTrips(): Promise<TripSummary[]> {
    return this.store.trips
      .map((t) => this.withRelations(t))
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at) || a.name.localeCompare(b.name, "es"));
  }

  async getTripById(id: string): Promise<TripDetail | null> {
    const t = this.store.trips.find((x) => x.id === id);
    return t ? this.withRelations(t) : null;
  }

  async findTripIdByExternalRef(providerId: string, externalRef: string): Promise<string | null> {
    return this.store.trips.find((t) => t.provider_id === providerId && t.external_ref === externalRef)?.id ?? null;
  }

  async saveTrip(input: TripRecord): Promise<{ id: string; slug: string }> {
    const existing = input.id ? this.store.trips.find((t) => t.id === input.id) : undefined;
    if (input.id && !existing) throw new RepositoryError("Viaje no encontrado", "not_found");
    if (this.store.trips.some((t) => t.slug === input.slug && t.id !== input.id)) {
      throw new RepositoryError("Ya existe un viaje con ese slug", "conflict");
    }
    const destination = this.store.destinations.find((d) => d.id === input.destination_id);
    const category = this.store.categories.find((c) => c.id === input.category_id);
    if (!destination || !category) throw new RepositoryError("Destino o categoría no válidos", "validation");
    if (input.provider_id && !this.store.providers.some((p) => p.id === input.provider_id)) {
      throw new RepositoryError("Proveedor no válido", "validation");
    }
    if (input.provider_id && input.external_ref && this.store.trips.some((t) => t.provider_id === input.provider_id && t.external_ref === input.external_ref && t.id !== input.id)) {
      throw new RepositoryError("Ya existe una oferta de ese proveedor con esa referencia", "conflict");
    }

    const id = existing?.id ?? randomUUID();
    const now = new Date().toISOString();
    const trip: TripDetail = {
      id,
      name: input.name,
      slug: input.slug,
      short_description: input.short_description,
      description: input.description,
      destination_id: input.destination_id,
      category_id: input.category_id,
      duration_days: input.duration_days,
      interests: input.interests,
      recommended_group_types: input.recommended_group_types,
      min_participants: input.min_participants,
      max_participants: input.max_participants,
      seasons: input.seasons,
      departure_cities: input.departure_cities,
      main_image: input.main_image,
      gallery: input.gallery,
      itinerary: input.itinerary,
      conditions: input.conditions,
      tags: input.tags,
      publication_status: input.publication_status,
      data_status: input.data_status,
      source_type: input.source_type,
      provider_id: input.provider_id,
      external_ref: input.external_ref,
      meal_plan: input.meal_plan,
      accommodation_level: input.accommodation_level,
      availability_status: input.availability_status,
      available_places: input.available_places,
      price_checked_at: input.price_checked_at ? `${input.price_checked_at}T00:00:00.000Z` : null,
      created_at: existing?.created_at ?? now,
      updated_at: now,
      destination,
      category,
      activities: input.activities.map((a) => ({ ...a, id: randomUUID(), trip_id: id })),
      accommodations: input.accommodations.map((a) => ({ ...a, id: randomUUID(), trip_id: id })),
      transports: input.transports.map((a) => ({ ...a, id: randomUUID(), trip_id: id })),
      services: input.services.map((a) => ({ ...a, id: randomUUID(), trip_id: id })),
      pricing_rules: input.pricing_rules.map((r: PricedRuleRecord) => ({ ...structuredClone(r), trip_id: id })),
    };
    if (existing) this.store.trips[this.store.trips.indexOf(existing)] = trip;
    else this.store.trips.push(trip);
    return { id, slug: trip.slug };
  }

  async setTripStatus(id: string, status: PublicationStatus): Promise<void> {
    const t = this.store.trips.find((x) => x.id === id);
    if (!t) throw new RepositoryError("Viaje no encontrado", "not_found");
    t.publication_status = status;
    t.updated_at = new Date().toISOString();
  }

  async saveDestination(input: DestinationInput): Promise<{ id: string }> {
    const dup = this.store.destinations.find(
      (d) => d.city.toLowerCase() === input.city.toLowerCase() && d.country.toLowerCase() === input.country.toLowerCase() && d.id !== input.id,
    );
    if (dup) throw new RepositoryError("Ese destino ya existe", "conflict");
    if (input.id) {
      const d = this.store.destinations.find((x) => x.id === input.id);
      if (!d) throw new RepositoryError("Destino no encontrado", "not_found");
      Object.assign(d, { ...input, id: d.id });
      return { id: d.id };
    }
    const d: Destination = { ...input, id: randomUUID() };
    this.store.destinations.push(d);
    return { id: d.id };
  }

  async deleteDestination(id: string): Promise<void> {
    if (this.store.trips.some((t) => t.destination_id === id)) {
      throw new RepositoryError("No se puede eliminar: hay viajes asociados a este destino", "conflict");
    }
    this.store.destinations = this.store.destinations.filter((d) => d.id !== id);
  }

  async listInquiries(filter?: { status?: InquiryStatus }): Promise<InquiryWithTrip[]> {
    return this.store.inquiries
      .filter((i) => !filter?.status || i.status === filter.status)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((i) => {
        const t = i.requested_trip_id ? this.store.trips.find((x) => x.id === i.requested_trip_id) : undefined;
        return structuredClone({ ...i, requested_trip: t ? { id: t.id, name: t.name, slug: t.slug } : null });
      });
  }

  async updateInquiry(id: string, patch: { status: InquiryStatus; internal_notes?: string | null }): Promise<Inquiry> {
    const i = this.store.inquiries.find((x) => x.id === id);
    if (!i) throw new RepositoryError("Solicitud no encontrada", "not_found");
    i.status = patch.status;
    if (patch.internal_notes !== undefined) i.internal_notes = patch.internal_notes;
    i.updated_at = new Date().toISOString();
    return structuredClone(i);
  }

  async getStats(today: string): Promise<CatalogStats> {
    const tripsByStatus = Object.fromEntries(PUBLICATION_STATUS_KEYS.map((k) => [k, 0])) as Record<PublicationStatus, number>;
    for (const t of this.store.trips) tripsByStatus[t.publication_status]++;
    const inquiriesByStatus = Object.fromEntries(INQUIRY_STATUS_KEYS.map((k) => [k, 0])) as Record<InquiryStatus, number>;
    for (const i of this.store.inquiries) inquiriesByStatus[i.status]++;
    const since = new Date(new Date(today).getTime() - 30 * 86400000).toISOString();
    return {
      tripsByStatus,
      inquiriesByStatus,
      inquiriesLast30Days: this.store.inquiries.filter((i) => i.created_at >= since).length,
      destinations: this.store.destinations.length,
    };
  }

  async listProviders(): Promise<Provider[]> {
    return structuredClone(this.store.providers).sort((a, b) => a.name.localeCompare(b.name, "es"));
  }

  async saveProvider(input: ProviderInput): Promise<{ id: string }> {
    if (this.store.providers.some((p) => p.name.toLowerCase() === input.name.toLowerCase() && p.id !== input.id)) {
      throw new RepositoryError("Ya existe un proveedor con ese nombre", "conflict");
    }
    const now = new Date().toISOString();
    if (input.id) {
      const p = this.store.providers.find((x) => x.id === input.id);
      if (!p) throw new RepositoryError("Proveedor no encontrado", "not_found");
      Object.assign(p, { ...input, id: p.id, updated_at: now });
      return { id: p.id };
    }
    const p: Provider = { ...input, id: randomUUID(), is_demo: false, created_at: now, updated_at: now };
    this.store.providers.push(p);
    return { id: p.id };
  }

  async getMarginSettings(): Promise<MarginSettings> {
    return { ...this.store.margin };
  }

  async applyMarginSettings(
    settings: Pick<MarginSettings, "margin_percent" | "margin_cap_per_person">,
    rules: Array<Pick<PricedRuleRecord, "id" | "price_per_person" | "supplements" | "cost">>,
  ): Promise<void> {
    const byId = new Map(rules.map((r) => [r.id, r]));
    for (const t of this.store.trips) {
      for (const r of t.pricing_rules) {
        const u = byId.get(r.id);
        if (!u) continue;
        r.price_per_person = u.price_per_person;
        r.supplements = structuredClone(u.supplements);
        r.cost = structuredClone(u.cost);
      }
    }
    this.store.margin = { ...settings, updated_at: new Date().toISOString() };
  }

  async listPriceHistory(filter?: { trip_id?: string; limit?: number }): Promise<PriceHistoryEntry[]> {
    const names = new Map(this.store.trips.map((t) => [t.id, t.name]));
    return this.store.history
      .filter((h) => !filter?.trip_id || h.trip_id === filter.trip_id)
      .sort((a, b) => b.recorded_at.localeCompare(a.recorded_at))
      .slice(0, filter?.limit ?? 500)
      .map((h) => ({ ...h, trip_name: names.get(h.trip_id) ?? "Oferta eliminada" }));
  }

  async appendPriceHistory(entries: NewPriceHistoryEntry[]): Promise<void> {
    const now = new Date().toISOString();
    this.store.history.push(...entries.map((e) => ({ ...e, id: randomUUID(), recorded_at: now })));
  }
}
