import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * Ends a session whose account no longer has a profile, then returns to
 * sign-in. Server Components cannot clear cookies, so they redirect here.
 */
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  await supabase.auth.signOut();
  const target = new URL("/sign-in", request.url);
  if (request.nextUrl.searchParams.get("error") === "profile") target.searchParams.set("error", "profile");
  return NextResponse.redirect(target);
}
