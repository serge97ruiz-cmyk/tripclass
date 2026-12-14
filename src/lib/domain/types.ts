import type {
  AccommodationLevel, AccommodationType, AgreementStatus, AvailabilityStatus, DataStatus, GroupType,
  InquirySource, InquiryStatus, IntegrationType, Interest, MealPlan, PriceHistoryReason, PricingSeason,
  ProviderType, PublicationStatus, Region, Season, ServiceType, SourceType, TransportType,
} from "./constants";

export interface Destination {
  id: string;
  country: string;
  city: string;
  region: Region;
  /** Wider area used in searches, e.g. "Andalucía", "Toscana". */
  area: string | null;
  description: string | null;
  latitude: number | null;
  longitude: number | null;
  images: string[];
}

export interface Category {
  id: string;
  slug: Interest;
  name: string;
  description: string | null;
  icon: string | null;
}

export interface ItineraryDay {
  day: number;
  title: string;
  description: string;
}

export interface Activity {
  id: string;
  trip_id: string;
  name: string;
  description: string | null;
  category: Interest | null;
}

export interface Accommodation {
  id: string;
  trip_id: string;
  name: string;
  accommodation_type: AccommodationType;
  capacity: number | null;
  features: string[];
}

export interface Transport {
  id: string;
  trip_id: string;
  transport_type: TransportType;
  origin: string | null;
  destination: string | null;
  details: string | null;
}

export interface Service {
  id: string;
  trip_id: string;
  name: string;
  description: string | null;
  service_type: ServiceType;
  included: boolean;
}

export interface Supplement {
  name: string;
  amount: number;
  /** "person": per participant; "group": flat amount for the whole group. */
  per: "person" | "group";
  optional: boolean;
  /**
   * Public tariffs only: mandatory per-person supplement already folded into
   * price_per_person (shown as "incluido", amount 0).
   */
  included_in_price?: boolean;
}

/**
 * Acquisition cost of a pricing rule as sold by the provider. Internal data:
 * readable by admins only (RLS), never sent to public pages.
 */
export interface PricingCost {
  cost_per_person: number;
  cost_supplements: Supplement[];
  margin_percent: number;
  margin_cap_per_person: number;
  priced_at: string;
}

/**
 * Public tariff: price_per_person is the FINAL price for the customer
 * (acquisition cost + mandatory per-person supplements + margin).
 */
export interface PricingRule {
  id: string;
  trip_id: string;
  season: PricingSeason;
  participant_min: number;
  participant_max: number;
  price_per_person: number;
  supplements: Supplement[];
  /** ISO date (YYYY-MM-DD) or null for open-ended. */
  validity_start: string | null;
  validity_end: string | null;
  conditions: string | null;
  /** Admin reads only. */
  cost?: PricingCost | null;
}

/**
 * A trip is an OFFER: a package sold by a provider (or by TripClass itself)
 * with its own tariffs, validity and availability.
 */
export interface Trip {
  id: string;
  name: string;
  slug: string;
  short_description: string;
  description: string;
  destination_id: string;
  duration_days: number;
  category_id: string;
  /** Secondary interests (category slugs) the trip also covers. */
  interests: Interest[];
  recommended_group_types: GroupType[];
  min_participants: number;
  max_participants: number;
  /** Seasons in which the trip operates. */
  seasons: Season[];
  /** Spanish cities with a configured departure. Empty = to be agreed. */
  departure_cities: string[];
  main_image: string | null;
  gallery: string[];
  itinerary: ItineraryDay[];
  conditions: string | null;
  tags: string[];
  publication_status: PublicationStatus;
  data_status: DataStatus;
  source_type: SourceType;
  provider_id: string | null;
  /** Provider's own reference for the offer (feeds/APIs). */
  external_ref: string | null;
  meal_plan: MealPlan | null;
  accommodation_level: AccommodationLevel | null;
  availability_status: AvailabilityStatus;
  /** Places left, if the provider reports them. */
  available_places: number | null;
  /** When the provider's price/availability was last checked. */
  price_checked_at: string | null;
  created_at: string;
  updated_at: string;
}

/**
 * Trip with its relations. Listings, search cards and the comparator need
 * accommodation, transport, services and activities, so the summary carries
 * them all (catalog sizes are in the hundreds).
 */
export interface TripSummary extends Trip {
  destination: Destination;
  category: Category;
  pricing_rules: PricingRule[];
  activities: Activity[];
  accommodations: Accommodation[];
  transports: Transport[];
  services: Service[];
}

/** Full trip used by the detail page and the admin editor. */
export type TripDetail = TripSummary;

export interface Provider {
  id: string;
  name: string;
  provider_type: ProviderType;
  integration_type: IntegrationType;
  agreement_status: AgreementStatus;
  website: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  notes: string | null;
  active: boolean;
  is_demo: boolean;
  created_at: string;
  updated_at: string;
}

export interface MarginSettings {
  /** Percentage over acquisition cost, e.g. 5 = 5 %. */
  margin_percent: number;
  /** Maximum margin per person in euros. */
  margin_cap_per_person: number;
  updated_at: string | null;
}

export interface PriceHistoryEntry {
  id: string;
  trip_id: string;
  trip_name?: string;
  season: PricingSeason;
  participant_min: number;
  participant_max: number;
  /** Package cost per person (base + mandatory per-person supplements). */
  cost_per_person: number;
  final_price_per_person: number;
  margin_percent: number;
  margin_cap_per_person: number;
  reason: PriceHistoryReason;
  price_checked_at: string | null;
  recorded_at: string;
}

export interface Inquiry {
  id: string;
  contact_name: string;
  email: string;
  phone: string | null;
  organization: string | null;
  group_type: GroupType | null;
  participants: number | null;
  origin: string | null;
  requested_trip_id: string | null;
  budget: number | null;
  preferred_dates: string | null;
  comments: string | null;
  source: InquirySource;
  status: InquiryStatus;
  internal_notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface InquiryWithTrip extends Inquiry {
  requested_trip: Pick<Trip, "id" | "name" | "slug"> | null;
}

export type UserRole = "admin" | "public";

export interface SessionUser {
  id: string;
  email: string;
  role: UserRole;
  fullName: string | null;
}
