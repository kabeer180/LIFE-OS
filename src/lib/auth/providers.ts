import "server-only";
import { getSupabaseConfig, isSupabaseConfigured } from "@/lib/env";
import { fetchWithTimeout } from "@/lib/supabase/fetch";
import { googleEnabledIn } from "./oauth";

/**
 * Asks Supabase Auth whether the Google provider is turned on, so the sign-in
 * page never shows a Google button that leads to an error. Any failure counts
 * as "not available": email sign-in keeps working either way.
 */
export async function isGoogleSignInEnabled(): Promise<boolean> {
  if (!isSupabaseConfigured()) return false;
  const { url, key } = getSupabaseConfig();
  try {
    const res = await fetchWithTimeout(5_000)(`${url}/auth/v1/settings`, {
      headers: { apikey: key },
      cache: "no-store",
    });
    if (!res.ok) return false;
    return googleEnabledIn(await res.json());
  } catch {
    return false;
  }
}
