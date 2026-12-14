import { describe, expect, it } from "vitest";
import { DemoRepository } from "@/lib/data/demo-repository";
import { signDemoToken, verifyDemoToken } from "@/lib/auth/demo-token";
import { inquiryInputSchema, tripInputSchema } from "@/lib/domain/schemas";
import type { SessionUser } from "@/lib/domain/types";
import { ForbiddenError, deleteDestination, saveDestination, saveTrip, setTripStatus, updateInquiry } from "@/lib/services/admin";
import { submitInquiry } from "@/lib/services/inquiries";
import { bySlug } from "./helpers";

const ADMIN: SessionUser = { id: "a", email: "admin@example.com", role: "admin", fullName: null };
const PUBLIC_USER: SessionUser = { id: "u", email: "user@example.com", role: "public", fullName: null };

const validInquiry = {
  contact_name: "Ana Pérez", email: "Ana@Example.com ", phone: "+34 600 123 123", group_type: "school",
  participants: "45", origin: "Soria", budget: "650", comments: "Viaje de 1º de Bachillerato", privacy_accepted: "on", source: "quote",
};

describe("inquiry validation", () => {
  it("accepts a valid request and normalises fields", () => {
    const r = inquiryInputSchema.safeParse(validInquiry);
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.email).toBe("ana@example.com");
      expect(r.data.participants).toBe(45);
    }
  });

  it.each([
    [{ email: "not-an-email" }, "email"],
    [{ privacy_accepted: undefined }, "privacy_accepted"],
    [{ contact_name: "A" }, "contact_name"],
    [{ participants: "0" }, "participants"],
    [{ phone: "call me maybe" }, "phone"],
    [{ group_type: "pirates" }, "group_type"],
    [{ comments: "x".repeat(2001) }, "comments"],
  ])("rejects invalid data %j", (patch, field) => {
    const r = inquiryInputSchema.safeParse({ ...validInquiry, ...patch });
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues.map((i) => i.path[0])).toContain(field);
  });

  it("strips control characters", () => {
    const r = inquiryInputSchema.parse({ ...validInquiry, comments: "Hola\u0000\u0007 mundo" });
    expect(r.comments).toBe("Hola mundo");
  });
});

describe("inquiry creation", () => {
  it("stores a valid request with status 'new'", async () => {
    const repo = DemoRepository.fresh();
    const res = await submitInquiry({ ...validInquiry, requested_trip_id: bySlug("roma-clasica-bachillerato").id }, repo);
    expect(res.status).toBe("success");
    const all = await repo.listInquiries();
    const created = all.find((i) => i.contact_name === "Ana Pérez")!;
    expect(created.status).toBe("new");
    expect(created.requested_trip?.slug).toBe("roma-clasica-bachillerato");
  });

  it("returns field errors and echoes values", async () => {
    const res = await submitInquiry({ ...validInquiry, email: "bad" }, DemoRepository.fresh());
    expect(res.status).toBe("error");
    if (res.status === "error") {
      expect(res.fieldErrors?.email).toBeDefined();
      expect(res.values?.contact_name).toBe("Ana Pérez");
    }
  });

  it("silently drops honeypot submissions", async () => {
    const repo = DemoRepository.fresh();
    const before = (await repo.listInquiries()).length;
    const res = await submitInquiry({ ...validInquiry, website: "http://spam" }, repo);
    expect(res.status).toBe("success");
    expect((await repo.listInquiries()).length).toBe(before);
  });

  it("rejects unknown trips", async () => {
    const res = await submitInquiry({ ...validInquiry, requested_trip_id: "00000000-0000-4000-8000-000000000000" }, DemoRepository.fresh());
    expect(res.status).toBe("error");
  });
});

describe("admin permissions", () => {
  const repo = DemoRepository.fresh();
  const roma = bySlug("roma-clasica-bachillerato");

  it.each([null, PUBLIC_USER])("rejects every admin operation for %j", async (user) => {
    await expect(saveTrip(user, repo, {})).rejects.toBeInstanceOf(ForbiddenError);
    await expect(setTripStatus(user, repo, roma.id, "archived")).rejects.toBeInstanceOf(ForbiddenError);
    await expect(saveDestination(user, repo, {})).rejects.toBeInstanceOf(ForbiddenError);
    await expect(deleteDestination(user, repo, roma.destination_id)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(updateInquiry(user, repo, {})).rejects.toBeInstanceOf(ForbiddenError);
    expect((await repo.getTripById(roma.id))!.publication_status).toBe("published");
  });

  it("lets admins publish/unpublish and hides unpublished trips from the public", async () => {
    const r = DemoRepository.fresh();
    expect((await setTripStatus(ADMIN, r, roma.id, "unpublished")).status).toBe("success");
    expect(await r.getPublishedTripBySlug(roma.slug)).toBeNull();
    expect((await r.listPublishedTrips()).some((t) => t.id === roma.id)).toBe(false);
    expect((await setTripStatus(ADMIN, r, roma.id, "bogus")).status).toBe("error");
  });

  it("creates and edits trips with nested data and pricing", async () => {
    const r = DemoRepository.fresh();
    const base = {
      name: "Escapada de prueba", slug: "escapada-de-prueba", short_description: "Una escapada breve de prueba",
      description: "Descripción suficientemente larga para validar.", destination_id: roma.destination_id, category_id: roma.category_id,
      duration_days: 3, recommended_group_types: ["school"], min_participants: 10, max_participants: 40,
      publication_status: "published", data_status: "pending",
      itinerary: [{ day: 1, title: "Llegada", description: "" }],
      pricing_rules: [{ season: "all", participant_min: 10, participant_max: 40, cost_per_person: "299", supplements: [], validity_start: "", validity_end: "" }],
      services: [{ name: "Seguro", description: "", service_type: "insurance", included: true }],
    };
    const created = await saveTrip(ADMIN, r, base);
    expect(created.status).toBe("success");
    const trip = await r.getPublishedTripBySlug("escapada-de-prueba");
    // El cliente ve coste + min(5 %, 150 €): 299 → 313,95 €. El coste no sale en la vista pública.
    expect(trip?.pricing_rules[0].price_per_person).toBe(313.95);
    expect(trip?.pricing_rules[0].cost).toBeUndefined();
    const adminTrip = await r.getTripById(trip!.id);
    expect(adminTrip?.pricing_rules[0].cost?.cost_per_person).toBe(299);
    expect(await r.listPriceHistory({ trip_id: trip!.id })).toHaveLength(1);
    expect(trip?.services).toHaveLength(1);

    const dup = await saveTrip(ADMIN, r, { ...base, name: "Otro" });
    expect(dup.status).toBe("error"); // slug conflict

    const invalid = await saveTrip(ADMIN, r, { ...base, slug: "Bad Slug", max_participants: 5 });
    expect(invalid.status).toBe("error");
    if (invalid.status === "error") expect(Object.keys(invalid.fieldErrors ?? {})).toEqual(expect.arrayContaining(["slug", "max_participants"]));
  });

  it("refuses to delete destinations in use", async () => {
    const r = DemoRepository.fresh();
    const res = await deleteDestination(ADMIN, r, roma.destination_id);
    expect(res.status).toBe("error");
  });

  it("updates inquiry status", async () => {
    const r = DemoRepository.fresh();
    const [first] = await r.listInquiries();
    const res = await updateInquiry(ADMIN, r, { id: first.id, status: "contacted", internal_notes: "Llamado" });
    expect(res.status).toBe("success");
    expect((await r.listInquiries({ status: "contacted" }))[0].internal_notes).toBe("Llamado");
    expect((await updateInquiry(ADMIN, r, { id: first.id, status: "lost" })).status).toBe("error");
  });

  it("requires a provider for third-party trips", () => {
    const r = tripInputSchema.safeParse({ ...structuredClone(roma), source_type: "third_party", provider_id: null, recommended_group_types: ["school"] });
    expect(r.success).toBe(false);
  });
});

describe("demo admin session token", () => {
  const secret = "x".repeat(40);
  it("verifies valid tokens and rejects tampering, wrong secrets and expiry", async () => {
    const token = await signDemoToken("admin@example.com", secret, 1000);
    expect(await verifyDemoToken(token, secret, 1001)).toEqual({ email: "admin@example.com" });
    expect(await verifyDemoToken(token, "y".repeat(40), 1001)).toBeNull();
    expect(await verifyDemoToken(token.replace(/^./, "A"), secret, 1001)).toBeNull();
    expect(await verifyDemoToken(token, secret, 1000 + 9 * 3600)).toBeNull();
    expect(await verifyDemoToken(undefined, secret)).toBeNull();
  });
});
