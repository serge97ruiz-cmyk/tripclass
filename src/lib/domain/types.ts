import type {
  AccommodationType, DataStatus, GroupType, InquirySource, InquiryStatus, Interest,
  PricingSeason, PublicationStatus, Region, Season, ServiceType, SourceType, TransportType,
} from "./constants";

export interface Destination {
  id: string;
  country: string;
  city: string;
  region: Region;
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
}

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
}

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
  created_at: string;
  updated_at: string;
}

/** Trip with the relations needed for listings, search and scoring. */
export interface TripSummary extends Trip {
  destination: Destination;
  category: Category;
  pricing_rules: PricingRule[];
}

/** Full trip used by the detail page and the admin editor. */
export interface TripDetail extends TripSummary {
  activities: Activity[];
  accommodations: Accommodation[];
  transports: Transport[];
  services: Service[];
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
