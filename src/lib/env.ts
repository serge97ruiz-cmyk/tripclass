/**
 * Centralised access to environment variables. Server-only secrets are read
 * lazily so that importing this module from shared code never leaks them.
 */

export function supabaseConfig(): { url: string; key: string } | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  // Supabase "publishable" keys replace the legacy "anon" key; accept both.
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  return url && key ? { url, key } : null;
}

export function isSupabaseConfigured(): boolean {
  return supabaseConfig() !== null;
}

export function openAIConfig(): { apiKey: string; model: string; baseUrl: string } | null {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return null;
  return {
    apiKey,
    model: process.env.OPENAI_MODEL || "gpt-4.1-mini",
    baseUrl: (process.env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, ""),
  };
}

/**
 * Demo admin credentials: only used when Supabase is NOT configured, to
 * allow exercising the admin panel locally. Requires an AUTH_SECRET of at
 * least 32 characters to sign the session cookie.
 */
export function demoAdminConfig(): { email: string; password: string; secret: string } | null {
  if (isSupabaseConfigured()) return null;
  const email = process.env.DEMO_ADMIN_EMAIL;
  const password = process.env.DEMO_ADMIN_PASSWORD;
  const secret = process.env.AUTH_SECRET;
  if (!email || !password || !secret || secret.length < 32) return null;
  return { email: email.toLowerCase(), password, secret };
}

export function siteUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");
}
