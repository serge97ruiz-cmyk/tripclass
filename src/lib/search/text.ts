import { normalizeText } from "@/lib/utils";

const STOPWORDS = new Set(
  "a al algo ante con contra de del desde donde durante el ella ellos en entre era es esta este esto estos hacia hasta la las le les lo los mas me mi muy nos nosotros o os para pero por que quien se sea ser si sin sobre son su sus tambien te tiene un una uno unos unas y ya queremos quiero somos vamos viaje viajes viajar grupo grupos dias dia personas".split(" "),
);

/** Meaningful tokens (accent-free, lowercase, no stopwords, ≥ 3 chars). */
export function tokenize(text: string): string[] {
  return [
    ...new Set(
      normalizeText(text)
        .split(/[^a-z0-9ñ]+/)
        .filter((t) => t.length >= 3 && !STOPWORDS.has(t)),
    ),
  ];
}

/**
 * Lightweight lexical relevance: share of query tokens present in the
 * document (prefix match, so "museo" matches "museos").
 * Semantic search with embeddings can replace this behind the same function.
 */
export function textRelevance(query: string, document: string): { factor: number; matched: string[] } {
  const q = tokenize(query);
  if (!q.length) return { factor: 0, matched: [] };
  const docTokens = tokenize(document);
  const matched = q.filter((t) => docTokens.some((d) => d.startsWith(t) || (t.startsWith(d) && d.length >= 4)));
  return { factor: matched.length / q.length, matched };
}
