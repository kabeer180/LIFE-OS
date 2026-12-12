"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { credentialsSchema, fieldErrorsOf, signUpSchema, type ActionState } from "@/lib/validation/schemas";
import { isValidTimeZone } from "@/lib/time/zone";
import { oauthCallbackUrl } from "@/lib/auth/oauth";

/** Only allow same-site relative redirects. */
function safeNext(value: FormDataEntryValue | null) {
  const next = typeof value === "string" ? value : "";
  return next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : "/home";
}

async function siteOrigin() {
  const h = await headers();
  const origin = h.get("origin");
  if (origin) return origin;
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? "http";
  return host ? `${proto}://${host}` : (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000");
}

export async function signIn(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = credentialsSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsOf(parsed.error) };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    const message =
      error.code === "invalid_credentials"
        ? "That email and password don't match an account."
        : error.code === "email_not_confirmed"
          ? "Confirm your email first. Check your inbox for the link."
          : `Sign-in failed: ${error.message}`;
    return { ok: false, message };
  }
  redirect(safeNext(formData.get("next")));
}

export async function signUp(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = signUpSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
    display_name: formData.get("display_name"),
  });
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsOf(parsed.error) };

  const tzInput = String(formData.get("timezone") ?? "");
  const timezone = isValidTimeZone(tzInput) ? tzInput : "UTC";

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: { display_name: parsed.data.display_name, timezone },
      emailRedirectTo: `${await siteOrigin()}/auth/callback?next=/onboarding`,
    },
  });

  if (error) {
    const message =
      error.code === "user_already_exists"
        ? "An account with that email already exists. Sign in instead."
        : error.code === "weak_password"
          ? "Choose a stronger password."
          : `Sign-up failed: ${error.message}`;
    return { ok: false, message };
  }

  if (data.session) redirect("/onboarding");
  return { ok: true, message: "Check your email for a confirmation link, then sign in." };
}

/**
 * Starts "Continue with Google". Supabase returns Google's consent URL and keeps
 * the PKCE verifier in a cookie; /auth/callback finishes the exchange.
 */
export async function signInWithGoogle(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: oauthCallbackUrl(await siteOrigin(), safeNext(formData.get("next"))),
      queryParams: { prompt: "select_account" },
    },
  });
  if (error || !data.url) {
    return { ok: false, message: `Google sign-in couldn't start${error ? `: ${error.message}` : "."} Try again, or use your email.` };
  }
  redirect(data.url);
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/sign-in");
}
