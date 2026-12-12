import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { safeTimeZone } from "@/lib/time/zone";
import type { Tables } from "@/lib/supabase/database.types";
import { nameFromMetadata } from "./oauth";

export type Viewer = {
  id: string;
  email: string | null;
  profile: Tables<"profiles">;
  timeZone: string;
  /** Name from the sign-in provider (e.g. Google), only for prefilling forms. */
  providerName: string | null;
};

/**
 * Data Access Layer entry point. Verifies the session with the auth server
 * (getClaims validates the JWT), loads the profile, and redirects to sign-in
 * when there is no valid session. Memoised per request.
 */
export const getViewer = cache(async (): Promise<Viewer> => {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (error || !claims?.sub) redirect("/sign-in");

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", claims.sub)
    .maybeSingle();

  // A failed query (database unreachable, timeout) goes to the error screen.
  // Redirecting here would bounce between sign-in and home.
  if (profileError) throw new Error(`Couldn't load your profile: ${profileError.message}`);
  // A valid session without a profile means the account was removed: end the session.
  if (!profile) redirect("/auth/sign-out?error=profile");

  return {
    id: claims.sub,
    email: typeof claims.email === "string" ? claims.email : null,
    profile,
    timeZone: safeTimeZone(profile.timezone),
    providerName: nameFromMetadata(claims.user_metadata),
  };
});

/** Like getViewer, but also sends first-time users to onboarding. */
export async function getOnboardedViewer() {
  const viewer = await getViewer();
  if (!viewer.profile.onboarded_at) redirect("/onboarding");
  return viewer;
}

export function firstName(viewer: Viewer) {
  const name = viewer.profile.display_name?.trim();
  if (name) return name.split(/\s+/)[0];
  return viewer.email?.split("@")[0] ?? "there";
}
