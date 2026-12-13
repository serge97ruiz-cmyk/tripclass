"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { DEMO_SESSION_COOKIE, DEMO_SESSION_TTL_SECONDS, safeEqualStrings, signDemoToken } from "@/lib/auth/demo-token";
import { getSessionUser } from "@/lib/auth/session";
import { getRepository } from "@/lib/data";
import { fieldErrors, loginSchema } from "@/lib/domain/schemas";
import { demoAdminConfig, isSupabaseConfigured } from "@/lib/env";
import { clientKey, rateLimit } from "@/lib/rate-limit";
import * as admin from "@/lib/services/admin";
import type { ActionState } from "@/lib/services/action-state";
import { createSupabaseServerClient } from "@/lib/supabase/server";

async function guarded<T>(fn: () => Promise<ActionState<T>>): Promise<ActionState<T>> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof admin.ForbiddenError) return { status: "error", message: e.message };
    throw e;
  }
}

/* ---------------------------- Authentication ---------------------------- */

export async function loginAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  if (!rateLimit(await clientKey("login"), 10, 15 * 60 * 1000)) {
    return { status: "error", message: "Demasiados intentos. Espera unos minutos." };
  }
  const parsed = loginSchema.safeParse({ email: formData.get("email"), password: formData.get("password") });
  if (!parsed.success) return { status: "error", message: "Revisa los datos", fieldErrors: fieldErrors(parsed.error) };
  const { email, password } = parsed.data;

  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return { status: "error", message: "Email o contraseña incorrectos" };
    const user = await getSessionUser();
    if (user?.role !== "admin") {
      await supabase.auth.signOut();
      return { status: "error", message: "Tu cuenta no tiene permisos de administración" };
    }
  } else {
    const demo = demoAdminConfig();
    if (!demo) return { status: "error", message: "El acceso de administración no está configurado" };
    const ok = (await safeEqualStrings(email.toLowerCase(), demo.email)) && (await safeEqualStrings(password, demo.password));
    if (!ok) return { status: "error", message: "Email o contraseña incorrectos" };
    (await cookies()).set(DEMO_SESSION_COOKIE, await signDemoToken(demo.email, demo.secret), {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: DEMO_SESSION_TTL_SECONDS,
    });
  }
  redirect("/admin");
}

export async function logoutAction(): Promise<void> {
  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.signOut();
  }
  (await cookies()).delete(DEMO_SESSION_COOKIE);
  redirect("/admin/login");
}

/* -------------------------------- Trips --------------------------------- */

export async function saveTripAction(payload: unknown): Promise<ActionState<{ id: string; slug: string }>> {
  return guarded(async () => {
    const result = await admin.saveTrip(await getSessionUser(), await getRepository(), payload);
    if (result.status === "success") {
      revalidatePath("/admin/viajes");
      revalidatePath("/viajes", "layout");
    }
    return result;
  });
}

export async function setTripStatusAction(formData: FormData): Promise<void> {
  const res = await guarded(async () =>
    admin.setTripStatus(await getSessionUser(), await getRepository(), String(formData.get("id") ?? ""), String(formData.get("status") ?? "")),
  );
  if (res.status === "error") throw new Error(res.message);
  revalidatePath("/admin/viajes");
}

/* ----------------------------- Destinations ----------------------------- */

export async function saveDestinationAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const images = String(formData.get("images") ?? "")
    .split(/\s*\n\s*/)
    .map((s) => s.trim())
    .filter(Boolean);
  const payload = {
    id: formData.get("id") || undefined,
    country: formData.get("country"),
    city: formData.get("city"),
    region: formData.get("region"),
    description: formData.get("description"),
    latitude: formData.get("latitude"),
    longitude: formData.get("longitude"),
    images,
  };
  const res = await guarded(async () => admin.saveDestination(await getSessionUser(), await getRepository(), payload));
  if (res.status === "success") {
    revalidatePath("/admin/destinos");
    return { status: "success", message: res.message };
  }
  return res;
}

export async function deleteDestinationAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const res = await guarded(async () => admin.deleteDestination(await getSessionUser(), await getRepository(), String(formData.get("id") ?? "")));
  if (res.status === "success") revalidatePath("/admin/destinos");
  return res;
}

/* ------------------------------ Inquiries ------------------------------- */

export async function updateInquiryAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const payload = { id: formData.get("id"), status: formData.get("status"), internal_notes: formData.get("internal_notes") ?? undefined };
  const res = await guarded(async () => admin.updateInquiry(await getSessionUser(), await getRepository(), payload));
  if (res.status === "success") {
    revalidatePath("/admin/solicitudes");
    revalidatePath("/admin");
  }
  return res;
}
