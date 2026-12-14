import {
  SPANISH_CITIES, type AccommodationLevel, type GroupType, type Interest, type MealPlan, type Region, type Season,
  type SpecialNeed, type TransportType,
} from "@/lib/domain/constants";
import { normalizeText } from "@/lib/utils";

/** A destination the parser may recognise (taken from the real catalog). */
export interface KnownPlace {
  city: string;
  country: string;
  region: Region;
  /** Wider area ("Andalucía", "Toscana"). */
  area?: string | null;
}

export interface HeuristicResult {
  group_type?: GroupType;
  participants?: number;
  origin?: string;
  destination_region?: Region;
  destination?: string;
  duration_days?: number;
  season?: Season;
  month?: number;
  date_from?: string;
  date_to?: string;
  budget_max?: number;
  accommodation_level?: AccommodationLevel;
  transport_mode?: TransportType;
  meal_plan?: MealPlan;
  activities?: string;
  interests: Interest[];
  special_needs: SpecialNeed[];
}

const NUMBER_WORDS: Record<string, number> = {
  un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10,
  once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, dieciseis: 16, diecisiete: 17, dieciocho: 18,
  diecinueve: 19, veinte: 20, veinticinco: 25, treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60,
  setenta: 70, ochenta: 80, noventa: 90, cien: 100, ciento: 100, doscientos: 200,
};

/** Normalises text and converts number words and thousand separators to digits. */
export function prepareText(raw: string): string {
  let t = normalizeText(raw);
  // "1.200" / "1 200" → "1200" (thousands), keep decimals out of scope.
  t = t.replace(/(\d)[.\s](\d{3})(?!\d)/g, "$1$2");
  // "treinta y cinco" → 35
  t = t.replace(/\b(veinti|treinta|cuarenta|cincuenta|sesenta|setenta|ochenta|noventa) y (uno|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve)\b/g,
    (_m, tens: string, unit: string) => String((NUMBER_WORDS[tens] ?? 0) + (NUMBER_WORDS[unit] ?? 0)));
  t = t.replace(/\b[a-z]+\b/g, (w) => {
    // Keep "un/una" as words unless directly followed by a unit (handled below).
    if (w === "un" || w === "una" || w === "uno") return w;
    return NUMBER_WORDS[w] !== undefined ? String(NUMBER_WORDS[w]) : w;
  });
  return t;
}

const PEOPLE = "(?:alumn[oa]s|estudiantes|personas|participantes|chic[oa]s|ni[nñ][oa]s|soci[oa]s|empleados|trabajadores|compa[nñ]eros|amig[oa]s|miembros|jugador(?:es|as)|coralistas|musicos|pax|universitarios|adultos|viajeros|profesores|deportistas|integrantes|chavales|jovenes|mayores|jubilados|familias)";

function findParticipants(t: string): number | undefined {
  const patterns = [
    new RegExp(`\\b(\\d{1,4})\\s+(?:\\w+\\s+){0,2}?${PEOPLE}\\b`),
    /\bsomos\s+(?:unos?\s+|unas\s+|aproximadamente\s+|alrededor de\s+)?(\d{1,4})\b/,
    /\bgrupo de\s+(?:unos?\s+|unas\s+)?(\d{1,4})\b/,
    /\bpara\s+(\d{1,4})\s+(?:personas|pax)\b/,
  ];
  for (const p of patterns) {
    const m = t.match(p);
    if (m) {
      const n = Number(m[1]);
      if (n >= 1 && n <= 2000) return n;
    }
  }
  return undefined;
}

function findDuration(t: string): number | undefined {
  let m = t.match(/\b(\d{1,2})\s*dias?\b/);
  if (m) return Number(m[1]);
  m = t.match(/\b(\d{1,2})\s*noches?\b/);
  if (m) return Number(m[1]) + 1;
  if (/\b(una|1) semana\b/.test(t)) return 7;
  m = t.match(/\b(\d)\s*semanas\b/);
  if (m) return Number(m[1]) * 7;
  if (/\bquincena\b/.test(t)) return 15;
  if (/\bfin de semana\b/.test(t)) return 3;
  if (/\bpuente\b/.test(t)) return 4;
  return undefined;
}

function findBudget(t: string, participants?: number): number | undefined {
  const money = [...t.matchAll(/(\d{2,6})\s*(?:€|euros?\b|eur\b)/g)].map((m) => ({ value: Number(m[1]), index: m.index ?? 0 }));
  const fallback = t.match(/(?:presupuesto|maximo|hasta|no mas de)\s+(?:de\s+|maximo\s+(?:de\s+)?)?(\d{2,6})\b/);
  const candidate = money[0] ?? (fallback ? { value: Number(fallback[1]), index: fallback.index ?? 0 } : undefined);
  if (!candidate) return undefined;
  const after = t.slice(candidate.index, candidate.index + 40);
  const total = /\b(en total|para todo el grupo|por grupo|todo el grupo)\b/.test(after);
  if (total && participants) return Math.round(candidate.value / participants);
  return candidate.value >= 1 && candidate.value <= 100000 ? candidate.value : undefined;
}

const MONTHS: Array<[RegExp, number]> = [
  [/\benero\b/, 1], [/\bfebrero\b/, 2], [/\bmarzo\b/, 3], [/\babril\b/, 4], [/\bmayo\b/, 5], [/\bjunio\b/, 6],
  [/\bjulio\b/, 7], [/\bagosto\b/, 8], [/\bseptiembre|setiembre\b/, 9], [/\boctubre\b/, 10], [/\bnoviembre\b/, 11], [/\bdiciembre\b/, 12],
];

function findSeason(t: string): { season?: Season; month?: number } {
  if (/\bprimavera|semana santa|pascua\b/.test(t)) return { season: "spring" };
  if (/\bverano|vacaciones de verano\b/.test(t)) return { season: "summer" };
  if (/\botono\b/.test(t)) return { season: "autumn" };
  if (/\binvierno|navidad|semana blanca|nieve\b/.test(t)) return { season: "winter" };
  for (const [re, month] of MONTHS) if (re.test(t)) return { month };
  return {};
}

/** Order matters: the first rule that matches wins. */
const GROUP_RULES: Array<[GroupType, RegExp]> = [
  ["professional", /\b(colegio (?:oficial )?(?:profesional|de (?:abogados|medicos|arquitectos|ingenieros|enfermeria|farmaceuticos|economistas))|asociacion (?:profesional|sectorial|empresarial)|organizacion profesional|camara de comercio|congreso|jornadas? profesional\w*|profesionales del sector)\b/],
  ["corporate", /\b(empresa|compania|corporativ\w*|incentivo|team building|convencion|equipo comercial|plantilla|empleados|trabajadores)\b/],
  ["university", /\b(universidad|universitari\w*|fin de carrera|graduacion|facultad|erasmus|promocion|master|departamento universitario)\b/],
  ["school", /\b(alumn[oa]s|colegio|instituto|ies|ceip|bachillerato|de eso|la eso|primaria|secundaria|fp|formacion profesional|ciclo formativo|escolar\w*|profesor\w*|centro educativo|curso escolar)\b/],
  ["sports", /\b(club (?:deportivo|de futbol|de baloncesto|de balonmano|de montana|de atletismo|ciclista|de natacion|de remo|de rugby|de tenis|de padel|de voleibol|de esqui)|equipo de \w+|deportistas|jugador(?:es|as)|torneo|federacion|escuela de futbol)\b/],
  ["seniors", /\b(personas mayores|mayores|jubilad[oa]s|tercera edad|pensionistas|senior\w*|centro de dia|hogar del jubilado)\b/],
  ["cultural", /\b(asociacion|club|coro|coral|banda|orquesta|pena|hermandad|cofradia|agrupacion|ateneo|casa regional)\b/],
  ["family", /\b(familias|en familia|con (?:nuestros |los )?hij[oa]s|padres e hij[oa]s|primos)\b/],
  ["friends", /\b(amig[oa]s|despedida|cumpleanos|cuadrilla|pandilla)\b/],
];

const LEVEL_RULES: Array<[AccommodationLevel, RegExp]> = [
  ["high", /\b((?:4|5) estrellas|lujo|calidad alta|alta calidad|gama alta|categoria superior|alojamiento superior)\b/],
  ["mid", /\b(3 estrellas|calidad media|gama media|nivel medio|categoria media|alojamiento estandar|calidad estandar)\b/],
  ["basic", /\b(albergues?|(?:1|2) estrellas|economic\w*|basico|low cost|sencillo)\b/],
];

const TRANSPORT_RULES: Array<[TransportType, RegExp]> = [
  ["plane", /\b(avion|vuelos?|volar|volando)\b/],
  ["train", /\b(tren|ave|alta velocidad)\b/],
  ["bus", /\b(autocar|autobus|bus)\b/],
  ["ferry", /\b(ferry)\b/],
];

const MEAL_RULES: Array<[MealPlan, RegExp]> = [
  ["all_inclusive", /\b(todo incluido)\b/],
  ["full_board", /\b(pension completa)\b/],
  ["half_board", /\b(media pension)\b/],
  ["room_only", /\b(solo alojamiento)\b/],
  ["breakfast", /\b(alojamiento y desayuno|con desayuno|desayuno incluido)\b/],
];

const ACTIVITY_TERMS: Array<[string, RegExp]> = [
  ["visitas guiadas", /\b(visitas? guiadas?|guias? oficial\w*|con guia)\b/],
  ["excursiones", /\bexcursion\w*\b/],
  ["museos", /\bmuseos?\b/],
  ["senderismo", /\b(senderismo|rutas? a pie|trekking)\b/],
  ["rafting", /\brafting\b/],
  ["kayak", /\b(kayak|piragu\w*|canoa)\b/],
  ["esquí", /\b(esqui|snowboard)\b/],
  ["surf", /\bsurf\b/],
  ["flamenco", /\bflamenco\b/],
  ["cata de vinos", /\b(cata de vinos|bodegas?|enoturismo)\b/],
  ["talleres", /\btaller\w*\b/],
  ["espectáculos", /\b(espectaculos?|musical(?:es)?|teatro)\b/],
  ["conciertos", /\bconciertos?\b/],
  ["parque temático", /\bparques? tematicos?\b/],
  ["paseo en barco", /\b(paseo en barco|crucero|barco)\b/],
  ["team building", /\bteam building\b/],
];

const MONTH_NAMES: Record<string, number> = {
  enero: 1, febrero: 2, marzo: 3, abril: 4, mayo: 5, junio: 6, julio: 7, agosto: 8,
  septiembre: 9, setiembre: 9, octubre: 10, noviembre: 11, diciembre: 12,
};
const MONTH_RE = Object.keys(MONTH_NAMES).join("|");

const pad = (n: number) => String(n).padStart(2, "0");

function isoDate(year: number, month: number, day: number): string | undefined {
  const d = new Date(Date.UTC(year, month - 1, day));
  if (d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) return undefined;
  return `${year}-${pad(month)}-${pad(day)}`;
}

/** Year for a day/month without year: the next occurrence from today. */
function inferYear(month: number, day: number, today: string): number {
  const year = Number(today.slice(0, 4));
  return `${year}-${pad(month)}-${pad(day)}` >= today ? year : year + 1;
}

/**
 * Explicit dates: "del 10 al 13 de octubre", "el 15 de abril de 2027",
 * "10/10/2027". Dates without a year need `today` to be resolved.
 */
function findDates(t: string, today?: string): { date_from?: string; date_to?: string } {
  let m = t.match(new RegExp(`\\bdel (\\d{1,2}) al (\\d{1,2}) de (${MONTH_RE})(?: de (\\d{4}))?`));
  if (m) {
    const month = MONTH_NAMES[m[3]];
    const [d1, d2] = [Number(m[1]), Number(m[2])];
    const year = m[4] ? Number(m[4]) : today ? inferYear(month, d1, today) : undefined;
    if (!year) return {};
    return { date_from: isoDate(year, month, d1), date_to: isoDate(year, month, d2) };
  }
  m = t.match(new RegExp(`\\b(\\d{1,2}) de (${MONTH_RE})(?: de (\\d{4}))?`));
  if (m) {
    const month = MONTH_NAMES[m[2]];
    const day = Number(m[1]);
    const year = m[3] ? Number(m[3]) : today ? inferYear(month, day, today) : undefined;
    return year ? { date_from: isoDate(year, month, day) } : {};
  }
  const numeric = [...t.matchAll(/\b(\d{1,2})[/-](\d{1,2})[/-](\d{4})\b/g)].map((x) => isoDate(Number(x[3]), Number(x[2]), Number(x[1])));
  if (numeric[0]) return { date_from: numeric[0], date_to: numeric[1] };
  return {};
}

const INTEREST_RULES: Array<[Interest, RegExp]> = [
  ["culture", /\b(cultur\w*|histori\w*|museos?|monumentos?|arte|patrimonio|arqueolog\w*)\b/],
  ["leisure", /\b(ocio|diversion|divertid\w*|parques? tematicos?|atracciones|entretenimiento|pasarlo bien)\b/],
  ["adventure", /\b(aventura|naturaleza|montana|senderismo|multiaventura|rafting|barranquismo|excursion\w* al aire libre|rutas?)\b/],
  ["beach", /\b(playas?|sol|calas?|costa|mar)\b/],
  ["sport", /\b(deport\w*|esqui|surf|futbol|baloncesto|regata|vela|torneo|snowboard)\b/],
  ["music", /\b(musica\w*|concierto\w*|espectaculo\w*|teatro|festival\w*|coro|banda|opera)\b/],
  ["languages", /\b(idiomas?|ingles|frances|aleman|italiano|inmersion|curso de idiomas|clases de|aprendizaje|educativ\w*)\b/],
  ["gastronomy", /\b(gastronom\w*|comida|cocina|vinos?|enolog\w*|tapas|pintxos)\b/],
  ["combined", /\b(combinad\w*|varias ciudades|circuito|ruta por)\b/],
];

const NEED_RULES: Array<[SpecialNeed, RegExp]> = [
  ["accessibility", /\b(silla de ruedas|movilidad reducida|accesib\w*|discapacidad)\b/],
  ["dietary", /\b(celiac\w*|alergi\w*|intoleran\w*|vegetarian\w*|vegan\w*|halal|sin gluten)\b/],
  ["medical", /\b(diabet\w*|medicacion|atencion medica)\b/],
];

const REGION_RULES: Array<[Region, RegExp]> = [
  ["europe", /\b(europa|europe\w*)\b/],
  ["spain", /\b(espana|nacional|peninsula|territorio nacional)\b/],
  ["america", /\b(america|estados unidos|eeuu|latinoamerica)\b/],
  ["asia", /\b(asia|oriente)\b/],
  ["africa", /\b(africa)\b/],
];

function findOrigin(raw: string, t: string): string | undefined {
  const cities = [...SPANISH_CITIES].sort((a, b) => b.length - a.length);
  for (const city of cities) {
    const c = normalizeText(city);
    const re = new RegExp(`\\b(?:de|desde|salimos de|salida (?:de|desde)|saliendo de|en)\\s+${c.replace(/ /g, "\\s+")}\\b`);
    const m = t.match(re);
    if (m) {
      // Only treat it as origin if it isn't clearly the destination ("viajar a X").
      const before = t.slice(Math.max(0, (m.index ?? 0) - 12), m.index ?? 0);
      if (!/\b(a|hacia|visitar|conocer)\s*$/.test(before)) return city;
    }
  }
  void raw;
  return undefined;
}

function findDestination(t: string, places: KnownPlace[], origin?: string): KnownPlace | undefined {
  const o = origin ? normalizeText(origin) : undefined;
  const candidates = places.flatMap((p) => [
    { p, name: normalizeText(p.city), label: p.city },
    { p, name: normalizeText(p.country), label: p.country },
    ...(p.area ? [{ p, name: normalizeText(p.area), label: p.area }] : []),
  ]);
  for (const c of candidates.sort((a, b) => b.name.length - a.name.length)) {
    if (c.name.length < 4 || c.name === o || c.name === "espana") continue;
    if (new RegExp(`\\b${c.name.replace(/ /g, "\\s+")}\\b`).test(t)) return { ...c.p, city: c.label };
  }
  return undefined;
}

/**
 * Rule-based Spanish interpreter. Used when no AI provider is configured or
 * the AI call fails, so natural-language search always works.
 */
export function parseQueryHeuristically(raw: string, places: KnownPlace[] = [], today?: string): HeuristicResult {
  const t = prepareText(raw);
  const out: HeuristicResult = { interests: [], special_needs: [] };

  out.group_type = GROUP_RULES.find(([, re]) => re.test(t))?.[0];
  out.participants = findParticipants(t);
  out.duration_days = findDuration(t);
  out.budget_max = findBudget(t, out.participants);
  Object.assign(out, findSeason(t));
  Object.assign(out, findDates(t, today));
  if (out.date_from && out.date_to && !out.duration_days) {
    const days = Math.round((Date.parse(out.date_to) - Date.parse(out.date_from)) / 86400000) + 1;
    if (days >= 1 && days <= 60) out.duration_days = days;
  }
  if (out.date_from && !out.season && !out.month) out.month = Number(out.date_from.slice(5, 7));
  out.accommodation_level = LEVEL_RULES.find(([, re]) => re.test(t))?.[0];
  out.transport_mode = TRANSPORT_RULES.find(([, re]) => re.test(t))?.[0];
  out.meal_plan = MEAL_RULES.find(([, re]) => re.test(t))?.[0];
  const acts = ACTIVITY_TERMS.filter(([, re]) => re.test(t)).map(([label]) => label);
  if (acts.length) out.activities = acts.join(", ");
  out.origin = findOrigin(raw, t);

  const dest = findDestination(t, places, out.origin);
  if (dest) {
    out.destination = dest.city;
    out.destination_region = dest.region;
  }
  const region = REGION_RULES.find(([, re]) => re.test(t))?.[0];
  if (region) out.destination_region = region;

  out.interests = INTEREST_RULES.filter(([, re]) => re.test(t)).map(([i]) => i);
  out.special_needs = NEED_RULES.filter(([, re]) => re.test(t)).map(([n]) => n);
  if (out.participants && /\b(menores|ninos|ninas|primaria|de eso|la eso)\b/.test(t)) out.special_needs.push("minors");

  for (const k of Object.keys(out) as Array<keyof HeuristicResult>) if (out[k] === undefined) delete out[k];
  return out;
}
