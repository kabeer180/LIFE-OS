import "server-only";
import { headers } from "next/headers";

/** The site's own origin, for links in auth emails. */
export async function siteOrigin() {
  const configured = process.env.NEXT_PUBLIC_SITE_URL;
  const h = await headers();
  const origin = h.get("origin");
  if (origin) return origin;
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? "http";
  return host ? `${proto}://${host}` : (configured ?? "http://localhost:3000");
}

/** Only same-site relative paths; anything else falls back to Home. */
export { safeNext as safeNextPath } from "@/lib/auth/oauth";
