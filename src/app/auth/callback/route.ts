import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { safeNext } from "@/lib/auth/oauth";

/**
 * Completes email confirmation, magic-link sign-in and Google sign-in.
 * Supports both the PKCE `code` flow and the `token_hash` email-template flow.
 * Google sign-ins carry `via=google`, so a failure shows a Google-specific message.
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const next = safeNext(searchParams.get("next"));
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const failure = new URL(`/sign-in?error=${searchParams.get("via") === "google" ? "google" : "callback"}`, origin);

  // The provider reports a cancelled or refused sign-in with ?error=…
  if (searchParams.get("error")) return NextResponse.redirect(failure);

  const supabase = await createClient();

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(next, origin));
  } else if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    if (!error) return NextResponse.redirect(new URL(next, origin));
  }

  return NextResponse.redirect(failure);
}
