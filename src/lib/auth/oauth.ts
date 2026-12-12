/**
 * Helpers for signing in with an OAuth provider (Google) through Supabase Auth.
 * Pure functions, so they can be unit tested without a Supabase project.
 */

const FALLBACK = "/home";
const PROBE_ORIGIN = "https://lifeos.invalid";

/**
 * Only allow same-site relative redirects. Browsers drop tabs and newlines from
 * URLs and read a backslash as a slash, so "/\t/evil.example" or "/\\evil.example"
 * would leave the site: the path is resolved the way a browser would and kept
 * only if it stays on this origin.
 */
export function safeNext(value: unknown) {
  const next = typeof value === "string" ? value : "";
  if (!next.startsWith("/") || /[\u0000-\u001f\u007f\\]/.test(next)) return FALLBACK;
  try {
    const url = new URL(next, PROBE_ORIGIN);
    if (url.origin !== PROBE_ORIGIN) return FALLBACK;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return FALLBACK;
  }
}

/** Where Supabase sends the browser back to after Google has signed the user in. */
export function oauthCallbackUrl(origin: string, next: unknown) {
  const url = new URL("/auth/callback", origin);
  url.searchParams.set("next", safeNext(next));
  url.searchParams.set("via", "google");
  return url.toString();
}

/**
 * Reads whether the Google provider is turned on from the response of
 * Supabase Auth's public `GET /auth/v1/settings` endpoint.
 */
export function googleEnabledIn(settings: unknown): boolean {
  if (!settings || typeof settings !== "object") return false;
  const external = (settings as { external?: unknown }).external;
  if (!external || typeof external !== "object") return false;
  return (external as Record<string, unknown>).google === true;
}

/** The name Google shared, used only to prefill the onboarding form. */
export function nameFromMetadata(metadata: unknown): string | null {
  if (!metadata || typeof metadata !== "object") return null;
  const m = metadata as Record<string, unknown>;
  for (const key of ["display_name", "full_name", "name"]) {
    const value = m[key];
    if (typeof value === "string" && value.trim()) return value.trim().slice(0, 80);
  }
  return null;
}
