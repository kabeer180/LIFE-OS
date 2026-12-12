import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * The signed-in user's latest notifications, for the bell's polling. Runs with
 * the user's session, so row-level security limits it to their own rows.
 */
export async function GET() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims?.sub) return NextResponse.json({ error: "Not signed in." }, { status: 401 });

  const [items, unread] = await Promise.all([
    supabase.from("notifications").select("id, title, body, link, created_at, read_at").order("created_at", { ascending: false }).limit(20),
    supabase.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null),
  ]);
  if (items.error || unread.error) {
    return NextResponse.json({ error: "Couldn't load notifications." }, { status: 502 });
  }
  return NextResponse.json(
    { items: items.data, unread: unread.count ?? 0 },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
