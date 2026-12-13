import type { InquiryStatus, PublicationStatus } from "@/lib/domain/constants";
import type { DestinationInput, InquiryInput, TripInput } from "@/lib/domain/schemas";
import type { Category, Destination, Inquiry, InquiryWithTrip, TripDetail, TripSummary } from "@/lib/domain/types";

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

  // Public catalog
  listPublishedTrips(): Promise<TripSummary[]>;
  getPublishedTripBySlug(slug: string): Promise<TripDetail | null>;
  getPublishedTripsByIds(ids: string[]): Promise<TripDetail[]>;
  listCategories(): Promise<Category[]>;
  listDestinations(): Promise<Destination[]>;

  // Public writes
  createInquiry(input: Omit<InquiryInput, "privacy_accepted">): Promise<{ id: string }>;

  // Admin
  listAllTrips(): Promise<TripSummary[]>;
  getTripById(id: string): Promise<TripDetail | null>;
  saveTrip(input: TripInput): Promise<{ id: string; slug: string }>;
  setTripStatus(id: string, status: PublicationStatus): Promise<void>;
  saveDestination(input: DestinationInput): Promise<{ id: string }>;
  deleteDestination(id: string): Promise<void>;
  listInquiries(filter?: { status?: InquiryStatus }): Promise<InquiryWithTrip[]>;
  updateInquiry(id: string, patch: { status: InquiryStatus; internal_notes?: string | null }): Promise<Inquiry>;
  getStats(today: string): Promise<CatalogStats>;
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
