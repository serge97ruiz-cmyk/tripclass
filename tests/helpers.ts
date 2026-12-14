import { DEMO_DESTINATIONS, buildDemoTrips } from "@/lib/data/seed";
import type { TripSummary } from "@/lib/domain/types";

export const TODAY = "2026-12-13";
export const trips: TripSummary[] = buildDemoTrips();
export const places = DEMO_DESTINATIONS.map((d) => ({ city: d.city, country: d.country, region: d.region, area: d.area }));
export const bySlug = (slug: string) => {
  const t = trips.find((x) => x.slug === slug);
  if (!t) throw new Error(`no trip ${slug}`);
  return t;
};
