import {
  ACCOMMODATION_LEVELS, ACCOMMODATION_TYPES, AVAILABILITY_STATUSES, MEAL_PLANS, TRANSPORT_TYPES,
} from "@/lib/domain/constants";
import type { TripSummary } from "@/lib/domain/types";

/** Short, uniform descriptions of an offer used by cards, the detail page and the comparator. */
export function accommodationLabel(t: TripSummary): string | null {
  const a = t.accommodations[0];
  const level = t.accommodation_level ? ACCOMMODATION_LEVELS[t.accommodation_level] : null;
  if (!a && !level) return null;
  const type = a ? ACCOMMODATION_TYPES[a.accommodation_type] : null;
  return [type, level ? level.replace(/\s*\(.*\)$/, "").toLowerCase() : null].filter(Boolean).join(" · ");
}

export function transportLabel(t: TripSummary): string | null {
  const types = [...new Set(t.transports.map((x) => TRANSPORT_TYPES[x.transport_type]))];
  return types.length ? types.join(" + ") : null;
}

export function mealPlanLabel(t: TripSummary): string | null {
  return t.meal_plan ? MEAL_PLANS[t.meal_plan] : null;
}

export function includedServices(t: TripSummary): string[] {
  return t.services.filter((s) => s.included).map((s) => s.name);
}

export function availabilityLabel(t: TripSummary): string {
  const base = AVAILABILITY_STATUSES[t.availability_status];
  return t.available_places !== null && t.availability_status !== "sold_out" && t.availability_status !== "on_request"
    ? `${base} · ${t.available_places} plazas`
    : base;
}

export const AVAILABILITY_VARIANT = {
  available: "success",
  limited: "warning",
  on_request: "default",
  sold_out: "danger",
} as const;
