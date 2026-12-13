import type { SearchCriteria } from "@/lib/domain/schemas";

export type RawSearchParams = Record<string, string | string[] | undefined>;

/** Keeps the first value for scalar keys and all values for list keys. */
export function normalizeParams(sp: RawSearchParams, listKeys: string[] = ["interests", "special_needs"]): Record<string, string | string[]> {
  const out: Record<string, string | string[]> = {};
  for (const [k, v] of Object.entries(sp)) {
    if (v === undefined) continue;
    if (listKeys.includes(k)) out[k] = (Array.isArray(v) ? v : [v]).flatMap((x) => x.split(",")).filter(Boolean);
    else out[k] = Array.isArray(v) ? (v[0] ?? "") : v;
  }
  return out;
}

/** Serialises criteria to a query string (for refine links and quote prefill). */
export function criteriaToQuery(c: Partial<SearchCriteria>): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(c)) {
    if (v === undefined || v === null || v === "") continue;
    if (Array.isArray(v)) v.forEach((x) => p.append(k, String(x)));
    else p.set(k, String(v));
  }
  return p.toString();
}
