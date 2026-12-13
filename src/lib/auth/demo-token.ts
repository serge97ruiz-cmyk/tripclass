/**
 * Signed session token for the demo admin (only used when Supabase is not
 * configured). Format: base64url(JSON payload) + "." + base64url(HMAC-SHA256).
 * Uses Web Crypto so it works in the proxy and in server code alike.
 */
export const DEMO_SESSION_COOKIE = "tc_demo_admin";
export const DEMO_SESSION_TTL_SECONDS = 8 * 60 * 60;

interface DemoPayload {
  sub: string;
  role: "admin";
  exp: number;
}

const enc = new TextEncoder();

function b64url(bytes: ArrayBuffer | Uint8Array): string {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let s = "";
  for (const b of arr) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromB64url(s: string): Uint8Array {
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

async function hmac(secret: string, data: string): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(data)));
}

function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

export async function signDemoToken(email: string, secret: string, nowSeconds = Math.floor(Date.now() / 1000)): Promise<string> {
  const payload: DemoPayload = { sub: email, role: "admin", exp: nowSeconds + DEMO_SESSION_TTL_SECONDS };
  const body = b64url(enc.encode(JSON.stringify(payload)));
  return `${body}.${b64url(await hmac(secret, body))}`;
}

export async function verifyDemoToken(
  token: string | undefined,
  secret: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): Promise<{ email: string } | null> {
  if (!token) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  try {
    const expected = await hmac(secret, body);
    if (!timingSafeEqual(expected, fromB64url(sig))) return null;
    const payload = JSON.parse(new TextDecoder().decode(fromB64url(body))) as DemoPayload;
    if (payload.role !== "admin" || typeof payload.sub !== "string" || payload.exp < nowSeconds) return null;
    return { email: payload.sub };
  } catch {
    return null;
  }
}

/** Constant-time comparison for passwords provided via environment. */
export async function safeEqualStrings(a: string, b: string): Promise<boolean> {
  const key = "tripclass-compare";
  return timingSafeEqual(await hmac(key, a), await hmac(key, b));
}
