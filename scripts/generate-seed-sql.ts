/**
 * Generates supabase/seed.sql from the demo data in src/lib/data/seed, so the
 * in-memory demo mode and a real Supabase database contain the same records.
 *
 *   npm run db:seed-sql
 *
 * All generated trips have data_status = 'demo' and must not be presented
 * as real commercial offers.
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { CATEGORY_SEED, DEMO_CATEGORIES, DEMO_DESTINATIONS, buildDemoTrips } from "../src/lib/data/seed";

const q = (v: unknown): string => {
  if (v === null || v === undefined) return "null";
  if (typeof v === "number") return String(v);
  if (typeof v === "boolean") return v ? "true" : "false";
  return `'${String(v).replace(/'/g, "''")}'`;
};
const arr = (v: string[]) => (v.length ? `array[${v.map(q).join(", ")}]::text[]` : "'{}'::text[]");
const json = (v: unknown) => `${q(JSON.stringify(v))}::jsonb`;
const row = (values: string[]) => `  (${values.join(", ")})`;

const out: string[] = [
  "-- GENERATED FILE: do not edit by hand. Run `npm run db:seed-sql`.",
  "-- TripClass DEMO data. These records are marked data_status = 'demo'",
  "-- and are NOT real commercial offers.",
  "begin;",
  "",
];

out.push("insert into public.categories (id, slug, name, description, icon, sort_order) values");
out.push(
  DEMO_CATEGORIES.map((c) => row([q(c.id), q(c.slug), q(c.name), q(c.description), q(c.icon), q(CATEGORY_SEED.find((s) => s.slug === c.slug)!.sort)])).join(",\n") +
    "\non conflict (id) do update set name = excluded.name, description = excluded.description, icon = excluded.icon, sort_order = excluded.sort_order;",
  "",
);

out.push("insert into public.destinations (id, country, city, region, description, latitude, longitude, images) values");
out.push(
  DEMO_DESTINATIONS.map((d) => row([q(d.id), q(d.country), q(d.city), q(d.region), q(d.description), q(d.latitude), q(d.longitude), arr(d.images)])).join(",\n") +
    "\non conflict (id) do update set description = excluded.description, images = excluded.images;",
  "",
);

const trips = buildDemoTrips();
out.push(
  "insert into public.trips (id, name, slug, short_description, description, destination_id, category_id, duration_days, interests, recommended_group_types, min_participants, max_participants, seasons, departure_cities, main_image, gallery, itinerary, conditions, tags, publication_status, data_status, source_type) values",
);
out.push(
  trips
    .map((t) =>
      row([
        q(t.id), q(t.name), q(t.slug), q(t.short_description), q(t.description), q(t.destination_id), q(t.category_id), q(t.duration_days),
        arr(t.interests), arr(t.recommended_group_types), q(t.min_participants), q(t.max_participants), arr(t.seasons), arr(t.departure_cities),
        q(t.main_image), arr(t.gallery), json(t.itinerary), q(t.conditions), arr(t.tags), q(t.publication_status), q(t.data_status), q(t.source_type),
      ]),
    )
    .join(",\n") + "\non conflict (id) do nothing;",
  "",
);

const ids = trips.map((t) => q(t.id)).join(", ");
for (const tbl of ["activities", "accommodations", "transports", "services", "pricing_rules"]) {
  out.push(`delete from public.${tbl} where trip_id in (${ids});`);
}
out.push("");

const children = (table: string, cols: string[], rows: string[][]) => {
  if (!rows.length) return;
  out.push(`insert into public.${table} (${cols.join(", ")}) values`);
  out.push(rows.map(row).join(",\n") + ";", "");
};

children("activities", ["id", "trip_id", "name", "description", "category", "position"],
  trips.flatMap((t) => t.activities.map((a, i) => [q(a.id), q(t.id), q(a.name), q(a.description), q(a.category), q(i)])));
children("accommodations", ["id", "trip_id", "name", "accommodation_type", "capacity", "features", "position"],
  trips.flatMap((t) => t.accommodations.map((a, i) => [q(a.id), q(t.id), q(a.name), q(a.accommodation_type), q(a.capacity), arr(a.features), q(i)])));
children("transports", ["id", "trip_id", "transport_type", "origin", "destination", "details", "position"],
  trips.flatMap((t) => t.transports.map((a, i) => [q(a.id), q(t.id), q(a.transport_type), q(a.origin), q(a.destination), q(a.details), q(i)])));
children("services", ["id", "trip_id", "name", "description", "service_type", "included", "position"],
  trips.flatMap((t) => t.services.map((a, i) => [q(a.id), q(t.id), q(a.name), q(a.description), q(a.service_type), q(a.included), q(i)])));
children("pricing_rules", ["id", "trip_id", "season", "participant_min", "participant_max", "price_per_person", "supplements", "validity_start", "validity_end", "conditions"],
  trips.flatMap((t) => t.pricing_rules.map((r) => [q(r.id), q(t.id), q(r.season), q(r.participant_min), q(r.participant_max), q(r.price_per_person), json(r.supplements), q(r.validity_start), q(r.validity_end), q(r.conditions)])));

out.push("commit;", "");
const file = join(process.cwd(), "supabase", "seed.sql");
writeFileSync(file, out.join("\n"));
console.log(`Wrote ${file} (${trips.length} demo trips)`);
