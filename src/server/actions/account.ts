"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getViewer } from "@/lib/auth/session";
import { fieldErrorsOf, type ActionState } from "@/lib/validation/schemas";
import { emailSchema, passwordSchema } from "@/lib/validation/planning";
import { siteOrigin } from "../origin";
import { logActivity } from "../activity";

/**
 * Sends a password-reset link with Supabase's built-in email (free, but
 * limited to a few emails per hour). The reply is the same whether or not an
 * account exists, so the form can't be used to discover accounts.
 */
export async function requestPasswordReset(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = emailSchema.safeParse({ email: formData.get("email") });
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsOf(parsed.error) };
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${await siteOrigin()}/auth/callback?next=/reset-password`,
  });
  if (error && (error.status === 429 || error.code === "over_email_send_rate_limit")) {
    return { ok: false, message: "Too many emails were sent recently. Wait a while, then try again." };
  }
  if (error && error.status && error.status >= 500) {
    return { ok: false, message: "The email service didn't respond. Try again in a minute." };
  }
  return { ok: true, message: "If an account uses that email, a reset link is on its way. Check your inbox and spam folder." };
}

/** Recent sign-ins by email link (password recovery) may set a new password without the old one. */
const RECOVERY_WINDOW_SECONDS = 30 * 60;

type Amr = { method?: string; timestamp?: number };

function recentLinkSignIn(amr: unknown) {
  if (!Array.isArray(amr)) return false;
  const now = Date.now() / 1000;
  return (amr as Amr[]).some(
    (a) => a && a.method && a.method !== "password" && typeof a.timestamp === "number" && now - a.timestamp < RECOVERY_WINDOW_SECONDS,
  );
}

/**
 * Sets a new password. The current password is required, unless the user has
 * just arrived from a password-reset email link.
 */
export async function updatePassword(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const viewer = await getViewer();
  const parsed = passwordSchema.safeParse({ password: formData.get("password"), confirm: formData.get("confirm") });
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsOf(parsed.error) };
  const fromReset = formData.get("mode") === "reset";

  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const viaLink = recentLinkSignIn(claimsData?.claims?.amr);

  if (!viaLink) {
    if (fromReset) {
      return { ok: false, message: "This reset link has expired. Request a new one from the sign-in page." };
    }
    const current = z.string().min(1).max(128).safeParse(formData.get("current"));
    if (!current.success) return { ok: false, fieldErrors: { current: ["Enter your current password."] } };
    if (!viewer.email) return { ok: false, message: "Your account has no email address, so the password can't be checked." };
    const { error: checkError } = await supabase.auth.signInWithPassword({ email: viewer.email, password: current.data });
    if (checkError) return { ok: false, fieldErrors: { current: ["That isn't your current password."] } };
  }

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    const message =
      error.code === "same_password"
        ? "Choose a password different from your current one."
        : error.code === "weak_password"
          ? "Choose a stronger password."
          : error.code === "reauthentication_needed"
            ? "For security, sign out and use “Forgot password” to set a new one."
            : `Couldn't change the password: ${error.message}`;
    return { ok: false, message };
  }
  await logActivity(supabase, { action: "account.password_changed", entity_type: "account", summary: "Password changed" });
  if (fromReset) redirect("/home?password=updated");
  return { ok: true, message: "Password changed." };
}

/**
 * Starts an email change. Supabase emails a confirmation link (to both
 * addresses when secure email change is on); the change applies only after
 * the link is opened.
 */
export async function updateEmail(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const viewer = await getViewer();
  const parsed = emailSchema.safeParse({ email: formData.get("email") });
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsOf(parsed.error) };
  if (parsed.data.email === viewer.email?.toLowerCase()) return { ok: false, fieldErrors: { email: ["That's already your email."] } };

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser(
    { email: parsed.data.email },
    { emailRedirectTo: `${await siteOrigin()}/auth/callback?next=/settings` },
  );
  if (error) {
    const message =
      error.code === "email_exists"
        ? "Another account already uses that email."
        : error.status === 429 || error.code === "over_email_send_rate_limit"
          ? "Too many emails were sent recently. Wait a while, then try again."
          : `Couldn't change the email: ${error.message}`;
    return { ok: false, message };
  }
  await logActivity(supabase, { action: "account.email_change_requested", entity_type: "account", summary: "Email change requested" });
  return { ok: true, message: `Check ${parsed.data.email} for a confirmation link. Your email changes once you open it.` };
}
