import "server-only";
import { connection } from "next/server";
import { isSupabaseConfigured } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { DemoRepository } from "./demo-repository";
import type { TripRepository } from "./repository";
import { SupabaseRepository } from "./supabase-repository";

export type { TripRepository, CatalogStats } from "./repository";
export { RepositoryError } from "./repository";

/**
 * Returns the repository for the current request. Catalog data is always
 * read at request time (connection()) so that admin changes are visible
 * immediately; static parts of each page are still prerendered.
 */
export async function getRepository(): Promise<TripRepository> {
  await connection();
  if (isSupabaseConfigured()) return new SupabaseRepository(await createSupabaseServerClient());
  return new DemoRepository();
}

export function dataMode(): "supabase" | "demo" {
  return isSupabaseConfigured() ? "supabase" : "demo";
}

/** Today's date (YYYY-MM-DD), read after connection() to stay request-time. */
export async function today(): Promise<string> {
  await connection();
  return new Date().toISOString().slice(0, 10);
}
