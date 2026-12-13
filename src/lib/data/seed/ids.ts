import { createHash } from "node:crypto";

/**
 * Deterministic RFC 4122-shaped UUID (version 5 layout) from a namespace and a
 * key, so demo data has stable ids across the in-memory store and seed.sql.
 */
export function demoId(namespace: string, key: string): string {
  const h = createHash("sha1").update(`tripclass:${namespace}:${key}`).digest("hex");
  const variant = ((parseInt(h[16], 16) & 0x3) | 0x8).toString(16);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-${variant}${h.slice(17, 20)}-${h.slice(20, 32)}`;
}
