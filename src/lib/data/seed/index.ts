import type { Inquiry, PriceHistoryEntry, TripDetail } from "@/lib/domain/types";
import { buildPriceHistory, buildTrip } from "./builder";
import { CATEGORIES, DESTINATIONS } from "./catalog";
import { demoId } from "./ids";
import { TRIP_SEEDS } from "./trips";

export { CATEGORIES, DESTINATIONS, CATEGORY_SEED, HERO_IMAGE, GROUP_IMAGE } from "./catalog";
export { DEMO_PROVIDERS } from "./providers";

export function buildDemoTrips(): TripDetail[] {
  return TRIP_SEEDS.map(buildTrip);
}

/** Offers that show an earlier provider price in the demo history. */
const WITH_PREVIOUS_PRICE = new Set(["roma-clasica-bachillerato", "sevilla-cordoba-escapada-cultural", "mallorca-familias-todo-incluido"]);

export function buildDemoPriceHistory(trips: TripDetail[]): PriceHistoryEntry[] {
  return buildPriceHistory(trips, WITH_PREVIOUS_PRICE);
}

export function buildDemoInquiries(): Inquiry[] {
  const roma = demoId("trip", "roma-clasica-bachillerato");
  return [
    {
      id: demoId("inquiry", "1"), contact_name: "Laura (DEMO)", email: "demo.colegio@example.com", phone: null,
      organization: "IES Ejemplo (DEMO)", group_type: "school", participants: 48, origin: "Soria",
      requested_trip_id: roma, budget: 650, preferred_dates: "Abril 2027", comments: "Solicitud de demostración.",
      source: "trip", status: "new", internal_notes: null, created_at: "2026-12-10T09:30:00.000Z", updated_at: "2026-12-10T09:30:00.000Z",
    },
    {
      id: demoId("inquiry", "2"), contact_name: "Javier (DEMO)", email: "demo.empresa@example.com", phone: "+34 600 000 000",
      organization: "Empresa Ejemplo S.L. (DEMO)", group_type: "corporate", participants: 35, origin: "Madrid",
      requested_trip_id: null, budget: 900, preferred_dates: "Octubre 2027", comments: "Incentivo para el equipo comercial (demo).",
      source: "quote", status: "in_review", internal_notes: "Proponer Marrakech o San Sebastián.", created_at: "2026-12-08T16:05:00.000Z", updated_at: "2026-12-09T10:00:00.000Z",
    },
    {
      id: demoId("inquiry", "3"), contact_name: "Carmen (DEMO)", email: "demo.asociacion@example.com", phone: null,
      organization: "Asociación Cultural Ejemplo (DEMO)", group_type: "cultural", participants: 35, origin: "Soria",
      requested_trip_id: demoId("trip", "sevilla-cordoba-escapada-cultural"), budget: 400, preferred_dates: "Octubre 2027",
      comments: "Tres días con visitas guiadas y alojamiento de calidad media (demo).",
      source: "trip", status: "new", internal_notes: null, created_at: "2026-12-12T11:20:00.000Z", updated_at: "2026-12-12T11:20:00.000Z",
    },
  ];
}

export const DEMO_CATEGORIES = CATEGORIES;
export const DEMO_DESTINATIONS = DESTINATIONS;
