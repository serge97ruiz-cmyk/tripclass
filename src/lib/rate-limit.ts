import "server-only";
import { headers } from "next/headers";

/**
 * Minimal fixed-window rate limiter kept in process memory. Good enough to
 * slow down abuse of public forms on a single instance; replace with a shared
 * store (e.g. Upstash/Redis or a Postgres table) when running several
 * instances.
 */
const buckets = new Map<string, { count: number; resetAt: number }>();

export async function clientKey(scope: string): Promise<string> {
  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
  return `${scope}:${ip}`;
}

export function rateLimit(key: string, limit: number, windowMs: number, now = Date.now()): boolean {
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    if (buckets.size > 10000) for (const [k, b] of buckets) if (b.resetAt <= now) buckets.delete(k);
    return true;
  }
  bucket.count++;
  return bucket.count <= limit;
}
