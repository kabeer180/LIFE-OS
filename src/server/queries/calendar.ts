import "server-only";
import type { SupabaseServerClient } from "@/lib/supabase/server";
import { expandEvents, type Occurrence, type StoredEvent } from "@/lib/calendar/expand";

export const EVENT_SELECT = "id, title, category, location, description, starts_at, ends_at, all_day, recurrence_rule, recurrence_exceptions, task_id";

/**
 * Every event occurrence overlapping [from, to). One-off events are filtered by
 * the database; repeating events are fetched when their series started before
 * the range ends and are expanded here, honouring removed dates.
 */
export async function loadOccurrences(supabase: SupabaseServerClient, from: Date, to: Date, tz: string): Promise<Occurrence[]> {
  const [single, repeating] = await Promise.all([
    supabase
      .from("calendar_events")
      .select(EVENT_SELECT)
      .is("recurrence_rule", null)
      .lt("starts_at", to.toISOString())
      .gt("ends_at", from.toISOString())
      .order("starts_at")
      .limit(1000),
    supabase
      .from("calendar_events")
      .select(EVENT_SELECT)
      .not("recurrence_rule", "is", null)
      .lt("starts_at", to.toISOString())
      .limit(500),
  ]);
  if (single.error) throw new Error(`Couldn't load your calendar: ${single.error.message}`);
  if (repeating.error) throw new Error(`Couldn't load your calendar: ${repeating.error.message}`);
  const events: StoredEvent[] = [...single.data, ...repeating.data].map((e) => ({
    ...e,
    recurrence_exceptions: e.recurrence_exceptions ?? [],
  }));
  return expandEvents(events, from, to, tz);
}
