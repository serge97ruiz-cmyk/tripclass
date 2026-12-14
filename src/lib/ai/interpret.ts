import "server-only";
import { openAIConfig } from "@/lib/env";
import { searchCriteriaSchema, type AiInterpretation, type InterpretableField, type SearchCriteria } from "@/lib/domain/schemas";
import { parseQueryHeuristically, prepareText, type KnownPlace } from "./heuristic-parser";
import { AIProviderError, requestInterpretation, type OpenAIOptions } from "./openai-client";

export interface Interpretation {
  criteria: SearchCriteria;
  missing: InterpretableField[];
  questions: string[];
  source: "openai" | "heuristic";
  warnings: string[];
}

const QUESTIONS: Partial<Record<InterpretableField, string>> = {
  participants: "¿Cuántas personas viajaríais aproximadamente?",
  group_type: "¿Qué tipo de grupo sois (colegio, asociación, club deportivo, empresa, familias, mayores…)?",
  budget_max: "¿Cuál es vuestro presupuesto máximo por persona?",
  duration_days: "¿Cuántos días os gustaría que durase el viaje?",
  season: "¿En qué fechas o temporada queréis viajar?",
  destination_region: "¿Tenéis algún destino o zona en mente (España, Europa…)?",
  origin: "¿Desde qué ciudad saldríais?",
};

/** Fields whose absence most affects search quality, in priority order. */
const IMPORTANT: InterpretableField[] = ["participants", "group_type", "budget_max", "duration_days", "season", "destination_region", "origin"];

export function missingFields(c: SearchCriteria): InterpretableField[] {
  const has: Record<InterpretableField, boolean> = {
    group_type: !!c.group_type,
    participants: !!c.participants,
    origin: !!c.origin,
    destination_region: !!(c.destination_region || c.destination),
    destination: !!(c.destination_region || c.destination),
    duration_days: !!c.duration_days,
    season: !!(c.season || c.month || c.date_from),
    budget_max: !!c.budget_max,
    interests: c.interests.length > 0,
  };
  return IMPORTANT.filter((f) => !has[f]);
}

/**
 * Drops numeric values that do not appear in the user's text: the model
 * must not invent participants or budgets.
 */
export function groundNumbers(ai: AiInterpretation, text: string): { value: AiInterpretation; dropped: string[] } {
  const prepared = prepareText(text);
  const numbers = new Set((prepared.match(/\d+/g) ?? []).map(Number));
  const value = { ...ai };
  const dropped: string[] = [];
  if (value.participants !== null && !numbers.has(value.participants)) {
    value.participants = null;
    dropped.push("participants");
  }
  if (value.date_from !== null) {
    // Exact dates must come from the text (the day number at least).
    const day = Number(value.date_from.slice(8, 10));
    if (!numbers.has(day)) {
      value.date_from = null;
      value.date_to = null;
      dropped.push("date_from");
    }
  }
  if (value.budget_max !== null && !numbers.has(value.budget_max)) {
    // Allow per-person budgets derived from an explicit group total.
    const derived = [...numbers].some((n) => [...numbers].some((p) => p > 0 && Math.round(n / p) === value.budget_max));
    if (!derived) {
      value.budget_max = null;
      dropped.push("budget_max");
    }
  }
  return { value, dropped };
}

function fromAi(ai: AiInterpretation): SearchCriteria {
  return searchCriteriaSchema.parse({
    group_type: ai.group_type ?? undefined,
    participants: ai.participants ?? undefined,
    origin: ai.origin ?? undefined,
    destination_region: ai.destination_region ?? undefined,
    destination: ai.destination ?? undefined,
    duration_days: ai.duration_days ?? undefined,
    season: ai.season ?? undefined,
    month: ai.month ?? (ai.date_from ? Number(ai.date_from.slice(5, 7)) : undefined),
    date_from: ai.date_from ?? undefined,
    date_to: ai.date_to ?? undefined,
    budget_max: ai.budget_max ?? undefined,
    accommodation_level: ai.accommodation_level ?? undefined,
    transport_mode: ai.transport_mode ?? undefined,
    meal_plan: ai.meal_plan ?? undefined,
    activities: ai.activities ?? undefined,
    interests: ai.interests,
    special_needs: ai.special_needs,
    keywords: ai.keywords ?? undefined,
  });
}

function buildQuestions(missing: InterpretableField[], aiQuestions: string[] = []): string[] {
  const generated = missing.map((f) => QUESTIONS[f]).filter((q): q is string => Boolean(q));
  return (aiQuestions.length ? aiQuestions : generated).slice(0, 3);
}

export interface InterpretOptions {
  places: KnownPlace[];
  /** Today (YYYY-MM-DD), to resolve dates without a year. */
  today?: string;
  /** Override provider config (tests). `null` forces the heuristic parser. */
  openai?: OpenAIOptions | null;
}

/**
 * Turns a natural-language request into validated search criteria.
 * The AI only interprets; trips, prices and availability always come from
 * the catalog. Without an API key (or on failure) a rule-based Spanish
 * parser is used so the search keeps working.
 */
export async function interpretQuery(text: string, opts: InterpretOptions): Promise<Interpretation> {
  const config = opts.openai === undefined ? openAIConfig() : opts.openai;
  const warnings: string[] = [];

  if (config) {
    try {
      const raw = await requestInterpretation(text, config, opts.today);
      const { value, dropped } = groundNumbers(raw, text);
      if (dropped.length) warnings.push("Hemos descartado datos que no aparecían en tu descripción.");
      const criteria = fromAi(value);
      const missing = missingFields(criteria);
      const aiQuestions = value.clarification_questions.filter((q) => q.trim().length > 5);
      return { criteria, missing, questions: missing.length ? buildQuestions(missing, aiQuestions) : [], source: "openai", warnings };
    } catch (e) {
      console.warn("[ai] interpretation failed, using heuristic parser:", e instanceof AIProviderError ? e.message : e);
      warnings.push("El asistente de IA no está disponible ahora mismo; hemos interpretado tu búsqueda de forma automática.");
    }
  }

  const h = parseQueryHeuristically(text, opts.places, opts.today);
  const criteria = searchCriteriaSchema.parse(h);
  const missing = missingFields(criteria);
  return { criteria, missing, questions: buildQuestions(missing), source: "heuristic", warnings };
}
