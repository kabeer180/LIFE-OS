import "server-only";
import type { SupabaseServerClient } from "@/lib/supabase/server";

type ActivityInput = {
  action: string;
  entity_type?: string;
  entity_id?: string | null;
  summary?: string;
  actor?: "user" | "assistant" | "automation" | "system";
  metadata?: Record<string, string | number | boolean | null>;
};

/**
 * Appends to the activity log. Logging must never break the user's action,
 * so failures are reported to the server console and otherwise ignored.
 */
export async function logActivity(supabase: SupabaseServerClient, input: ActivityInput) {
  const { error } = await supabase.from("activity_log").insert({
    action: input.action,
    entity_type: input.entity_type ?? null,
    entity_id: input.entity_id ?? null,
    summary: input.summary?.slice(0, 500) ?? null,
    actor: input.actor ?? "user",
    metadata: input.metadata ?? {},
  });
  if (error) console.error("[activity_log] insert failed:", error.message);
}
