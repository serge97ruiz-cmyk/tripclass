import { describe, expect, it, vi } from "vitest";
import { parseQueryHeuristically } from "@/lib/ai/heuristic-parser";
import { groundNumbers, interpretQuery, missingFields } from "@/lib/ai/interpret";
import type { AiInterpretation } from "@/lib/domain/schemas";
import { searchCriteriaSchema } from "@/lib/domain/schemas";
import { places } from "./helpers";

const ASSOCIATION = "Somos una asociación cultural de 35 personas de Soria. Queremos viajar tres días a Andalucía en octubre, con visitas guiadas, alojamiento de calidad media y un presupuesto máximo de 400 euros por persona.";
const REFERENCE = "Somos 50 alumnos de Bachillerato de Soria. Queremos viajar cinco días por Europa en primavera, combinando cultura y ocio, con un presupuesto máximo de 650 euros por persona";

describe("heuristic parser (no AI configured)", () => {
  it("parses the association example from the brief", () => {
    expect(parseQueryHeuristically(ASSOCIATION, places)).toEqual({
      group_type: "cultural",
      participants: 35,
      origin: "Soria",
      destination: "Andalucía",
      destination_region: "spain",
      duration_days: 3,
      month: 10,
      budget_max: 400,
      accommodation_level: "mid",
      activities: "visitas guiadas",
      interests: ["culture"],
      special_needs: [],
    });
  });

  it("recognises the new audiences", () => {
    const cases: Array<[string, string]> = [
      ["Club deportivo de fútbol base, 40 jugadores", "sports"],
      ["Colegio de abogados de Valencia, jornada profesional", "professional"],
      ["Asociación de jubilados de Burgos", "seniors"],
      ["Somos cinco familias con nuestros hijos", "family"],
      ["Despedida de soltera con 12 amigas", "friends"],
      ["Departamento universitario de la facultad de Historia", "university"],
      ["Instituto de Teruel, alumnos de 4.º de ESO", "school"],
    ];
    for (const [text, group] of cases) expect(parseQueryHeuristically(text, places).group_type, text).toBe(group);
  });

  it("extracts dates, transport, meal plan and accommodation", () => {
    const r = parseQueryHeuristically("Del 10 al 13 de octubre, en autocar, pensión completa en hotel de 4 estrellas, con rafting y senderismo", places, "2026-12-13");
    expect(r).toMatchObject({
      date_from: "2027-10-10", date_to: "2027-10-13", duration_days: 4, month: 10,
      transport_mode: "bus", meal_plan: "full_board", accommodation_level: "high",
    });
    expect(r.activities).toBe("senderismo, rafting");
    expect(parseQueryHeuristically("Salida el 15/04/2027 en avión", places).date_from).toBe("2027-04-15");
    // Without a reference date, a day/month without year is not turned into an exact date.
    expect(parseQueryHeuristically("el 3 de mayo", places).date_from).toBeUndefined();
  });

  it("parses the reference request", () => {
    expect(parseQueryHeuristically(REFERENCE, places)).toEqual({
      group_type: "school",
      participants: 50,
      origin: "Soria",
      destination_region: "europe",
      duration_days: 5,
      season: "spring",
      budget_max: 650,
      interests: ["culture", "leisure"],
      special_needs: [],
    });
  });

  it("recognises catalog destinations, companies, nights and totals", () => {
    const r = parseQueryHeuristically("Empresa de Madrid, 30 empleados, 3 noches en Marrakech en octubre, 27.000 € en total, team building y gastronomía", places);
    expect(r.group_type).toBe("corporate");
    expect(r.participants).toBe(30);
    expect(r.origin).toBe("Madrid");
    expect(r.destination).toBe("Marrakech");
    expect(r.destination_region).toBe("africa");
    expect(r.duration_days).toBe(4);
    expect(r.month).toBe(10);
    expect(r.budget_max).toBe(900);
    expect(r.interests).toContain("gastronomy");
  });

  it("detects students, special needs and weekends", () => {
    const r = parseQueryHeuristically("Viaje de fin de carrera para un fin de semana, uno de nosotros va en silla de ruedas y hay dos celíacos", places);
    expect(r.group_type).toBe("university");
    expect(r.duration_days).toBe(3);
    expect(r.special_needs).toEqual(expect.arrayContaining(["accessibility", "dietary"]));
  });

  it("does not take the origin city as destination", () => {
    const r = parseQueryHeuristically("Salimos desde Madrid, 40 personas, queremos ir a la playa", places);
    expect(r.origin).toBe("Madrid");
    expect(r.destination).toBeUndefined();
    expect(r.interests).toContain("beach");
  });
});

describe("interpretQuery", () => {
  it("falls back to the heuristic parser without API key and asks for missing data", async () => {
    const r = await interpretQuery("Queremos un viaje de aventura para el club de montaña", { places, openai: null });
    expect(r.source).toBe("heuristic");
    expect(r.criteria.group_type).toBe("sports");
    expect(r.missing).toEqual(expect.arrayContaining(["participants", "budget_max", "duration_days"]));
    expect(r.questions.length).toBeGreaterThan(0);
    expect(r.questions.length).toBeLessThanOrEqual(3);
  });

  const aiAnswer: AiInterpretation = {
    group_type: "school", participants: 50, origin: "Soria", destination_region: "europe", destination: null,
    date_from: null, date_to: null, month: null, duration_days: 5, season: "spring", budget_max: 650,
    accommodation_level: null, transport_mode: null, meal_plan: null, activities: null,
    interests: ["culture", "leisure"], special_needs: [], keywords: null, clarification_questions: [],
  };
  const okFetch = (payload: unknown, status = 200) =>
    vi.fn(async () => new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(payload) } }] }), { status }));
  const cfg = (fetchImpl: typeof fetch) => ({ apiKey: "test", model: "test-model", baseUrl: "https://example.invalid/v1", fetchImpl });

  it("uses validated AI output when available", async () => {
    const fetchImpl = okFetch(aiAnswer);
    const r = await interpretQuery(REFERENCE, { places, openai: cfg(fetchImpl as unknown as typeof fetch) });
    expect(r.source).toBe("openai");
    expect(r.criteria).toMatchObject({ group_type: "school", participants: 50, budget_max: 650, season: "spring" });
    expect(r.missing).toEqual([]);
    const body = JSON.parse((fetchImpl.mock.calls[0] as unknown as [string, RequestInit])[1].body as string);
    expect(body.response_format.json_schema.strict).toBe(true);
    expect(body.messages[2].content).toContain("Soria");
  });

  it("falls back when the AI answer violates the schema", async () => {
    const r = await interpretQuery(REFERENCE, { places, openai: cfg(okFetch({ ...aiAnswer, group_type: "aliens" }) as unknown as typeof fetch) });
    expect(r.source).toBe("heuristic");
    expect(r.warnings.length).toBe(1);
    expect(r.criteria.participants).toBe(50);
  });

  it("falls back on HTTP errors and network failures", async () => {
    const r1 = await interpretQuery(REFERENCE, { places, openai: cfg(okFetch(aiAnswer, 500) as unknown as typeof fetch) });
    expect(r1.source).toBe("heuristic");
    const r2 = await interpretQuery(REFERENCE, { places, openai: cfg((async () => { throw new TypeError("network"); }) as unknown as typeof fetch) });
    expect(r2.source).toBe("heuristic");
  });

  it("drops numbers the model invented", () => {
    const { value, dropped } = groundNumbers({ ...aiAnswer, participants: 80, budget_max: 999 }, "Somos un grupo de amigos, presupuesto 650 €");
    expect(value.participants).toBeNull();
    expect(value.budget_max).toBeNull();
    expect(dropped).toEqual(["participants", "budget_max"]);
  });

  it("keeps per-person budgets derived from an explicit total", () => {
    const { value } = groundNumbers({ ...aiAnswer, participants: 30, budget_max: 900 }, "30 personas, 27000 euros en total");
    expect(value.budget_max).toBe(900);
  });

  it("lists missing fields by priority", () => {
    expect(missingFields(searchCriteriaSchema.parse({ participants: 10 }))[0]).toBe("group_type");
  });
});
