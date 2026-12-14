import type { InquiryStatus, PublicationStatus } from "@/lib/domain/constants";
import type { DestinationInput, InquiryInput, ProviderInput, TripInput } from "@/lib/domain/schemas";
import type {
  Category, Destination, Inquiry, InquiryWithTrip, MarginSettings, PriceHistoryEntry, PricingCost, PricingRule,
  Provider, TripDetail, TripSummary,
} from "@/lib/domain/types";

/** A tariff ready to store: public (final) prices plus the internal cost. */
export type PricedRuleRecord = Omit<PricingRule, "trip_id" | "cost"> & { cost: PricingCost };

/** Validated trip input whose tariffs have been priced with the current margin. */
export type TripRecord = Omit<TripInput, "pricing_rules"> & { pricing_rules: PricedRuleRecord[] };

export type NewPriceHistoryEntry = Omit<PriceHistoryEntry, "id" | "recorded_at" | "trip_name">;

export interface CatalogStats {
  tripsByStatus: Record<PublicationStatus, number>;
  inquiriesByStatus: Record<InquiryStatus, number>;
  inquiriesLast30Days: number;
  destinations: number;
}

/**
 * Data access contract. UI and business logic depend only on this
 * interface; the concrete store (Supabase or in-memory demo) is chosen in
 * src/lib/data/index.ts.
 *
 * Authorization: write methods MUST be called only after the server has
 * verified the admin role (see src/lib/auth). The Supabase implementation is
 * additionally protected by RLS policies at the database level.
 */
export interface TripRepository {
  readonly kind: "supabase" | "demo";

  // Public catalog (never includes acquisition costs)
  listPublishedTrips(): Promise<TripSummary[]>;
  getPublishedTripBySlug(slug: string): Promise<TripDetail | null>;
  getPublishedTripsByIds(ids: string[]): Promise<TripDetail[]>;
  listCategories(): Promise<Category[]>;
  listDestinations(): Promise<Destination[]>;

  // Public writes
  createInquiry(input: Omit<InquiryInput, "privacy_accepted">): Promise<{ id: string }>;

  // Admin (tariffs include their cost)
  listAllTrips(): Promise<TripSummary[]>;
  getTripById(id: string): Promise<TripDetail | null>;
  saveTrip(record: TripRecord): Promise<{ id: string; slug: string }>;
  findTripIdByExternalRef(providerId: string, externalRef: string): Promise<string | null>;
  setTripStatus(id: string, status: PublicationStatus): Promise<void>;
  saveDestination(input: DestinationInput): Promise<{ id: string }>;
  deleteDestination(id: string): Promise<void>;
  listInquiries(filter?: { status?: InquiryStatus }): Promise<InquiryWithTrip[]>;
  updateInquiry(id: string, patch: { status: InquiryStatus; internal_notes?: string | null }): Promise<Inquiry>;
  getStats(today: string): Promise<CatalogStats>;

  // Providers
  listProviders(): Promise<Provider[]>;
  saveProvider(input: ProviderInput): Promise<{ id: string }>;

  // Margins & price history
  getMarginSettings(): Promise<MarginSettings>;
  /** Saves the margin and the re-priced public tariffs in one operation. */
  applyMarginSettings(
    settings: Pick<MarginSettings, "margin_percent" | "margin_cap_per_person">,
    rules: Array<Pick<PricedRuleRecord, "id" | "price_per_person" | "supplements" | "cost">>,
  ): Promise<void>;
  listPriceHistory(filter?: { trip_id?: string; limit?: number }): Promise<PriceHistoryEntry[]>;
  appendPriceHistory(entries: NewPriceHistoryEntry[]): Promise<void>;
}

export class RepositoryError extends Error {
  constructor(
    message: string,
    public readonly code: "not_found" | "conflict" | "forbidden" | "validation" | "unavailable" = "unavailable",
  ) {
    super(message);
    this.name = "RepositoryError";
  }
}
