import "server-only";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import type { SessionUser } from "@/lib/domain/types";
import { demoAdminConfig, isSupabaseConfigured } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { DEMO_SESSION_COOKIE, verifyDemoToken } from "./demo-token";

export class AuthorizationError extends Error {
  constructor(message = "No tienes permisos para realizar esta acción") {
    super(message);
    this.name = "AuthorizationError";
  }
}

/**
 * Returns the authenticated user and role, verified server-side:
 * - Supabase: the JWT is validated against Supabase Auth (getUser) and the
 *   role is read from public.profiles (protected by RLS).
 * - Demo mode: HMAC-signed cookie, only if demo admin credentials are set.
 */
export async function getSessionUser(): Promise<SessionUser | null> {
  // Session checks are always request-time (token expiry uses the clock).
  await connection();
  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) return null;
    const { data: profile } = await supabase.from("profiles").select("role, full_name").eq("id", data.user.id).maybeSingle();
    return {
      id: data.user.id,
      email: data.user.email ?? "",
      role: profile?.role === "admin" ? "admin" : "public",
      fullName: (profile?.full_name as string | null) ?? null,
    };
  }
  const demo = demoAdminConfig();
  if (!demo) return null;
  const token = (await cookies()).get(DEMO_SESSION_COOKIE)?.value;
  const verified = await verifyDemoToken(token, demo.secret);
  if (!verified || verified.email !== demo.email) return null;
  return { id: "demo-admin", email: verified.email, role: "admin", fullName: "Administrador (demo)" };
}

/** For pages and layouts: redirects to the login page if not an admin. */
export async function requireAdmin(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect("/admin/login");
  if (user.role !== "admin") redirect("/admin/login?error=forbidden");
  return user;
}

/** For server actions: throws instead of redirecting. */
export async function assertAdmin(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user || user.role !== "admin") throw new AuthorizationError();
  return user;
}

export function authMode(): "supabase" | "demo" | "disabled" {
  if (isSupabaseConfigured()) return "supabase";
  return demoAdminConfig() ? "demo" : "disabled";
}
