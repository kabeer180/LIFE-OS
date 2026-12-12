import "server-only";
import type { SupabaseServerClient } from "@/lib/supabase/server";
import type { Viewer } from "@/lib/auth/session";
import { formatClock, zonedTimeToUtc } from "@/lib/time/zone";
import { formatDuration } from "@/lib/focus/engine";

/**
 * Reminders are delivered as in-app notifications by a scheduled database job
 * (see private.deliver_due_reminders). These helpers keep at most one pending
 * reminder per task or event. Replaced reminders are dismissed, not deleted.
 */

function offsetPhrase(offset: number, verb: "Due" | "Starts", clock: string | null) {
  if (offset === 0) return clock ? `${verb} now, at ${clock}` : `${verb} today`;
  if (offset === 1440) return clock ? `${verb} tomorrow at ${clock}` : `${verb} tomorrow`;
  return clock ? `${verb} in ${formatDuration(offset)}, at ${clock}` : `${verb} in ${formatDuration(offset)}`;
}

async function dismissPending(supabase: SupabaseServerClient, entityType: "task" | "event", entityId: string) {
  const { error } = await supabase
    .from("reminders")
    .update({ dismissed_at: new Date().toISOString() })
    .eq("entity_type", entityType)
    .eq("entity_id", entityId)
    .is("sent_at", null)
    .is("dismissed_at", null);
  if (error) throw new Error(`Couldn't update the reminder: ${error.message}`);
}

/** Returns "set", "cleared" or "past" (the reminder time has already gone by). */
export async function syncTaskReminder(
  supabase: SupabaseServerClient,
  viewer: Viewer,
  task: { id: string; due_date: string | null; due_time: string | null },
  offset: number | null,
): Promise<"set" | "cleared" | "past"> {
  await dismissPending(supabase, "task", task.id);
  if (offset == null || !task.due_date) return "cleared";

  const base = zonedTimeToUtc(task.due_date, task.due_time ?? viewer.profile.day_starts_at, viewer.timeZone);
  const remindAt = new Date(base.getTime() - offset * 60_000);
  if (remindAt.getTime() < Date.now() - 60_000) return "past";

  const { error } = await supabase.from("reminders").insert({
    entity_type: "task",
    entity_id: task.id,
    remind_at: remindAt.toISOString(),
    offset_minutes: offset,
    channel: "in_app",
    message: offsetPhrase(offset, "Due", task.due_time ? task.due_time.slice(0, 5) : null),
  });
  if (error) throw new Error(`Couldn't save the reminder: ${error.message}`);
  return "set";
}

export async function syncEventReminder(
  supabase: SupabaseServerClient,
  viewer: Viewer,
  event: { id: string; starts_at: string; all_day: boolean },
  offset: number | null,
): Promise<"set" | "cleared" | "past"> {
  await dismissPending(supabase, "event", event.id);
  if (offset == null) return "cleared";
  const start = new Date(event.starts_at);
  const base = event.all_day
    ? zonedTimeToUtc(
        new Intl.DateTimeFormat("en-CA", { timeZone: viewer.timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(start),
        viewer.profile.day_starts_at,
        viewer.timeZone,
      )
    : start;
  const remindAt = new Date(base.getTime() - offset * 60_000);
  if (remindAt.getTime() < Date.now() - 60_000) return "past";

  const { error } = await supabase.from("reminders").insert({
    entity_type: "event",
    entity_id: event.id,
    remind_at: remindAt.toISOString(),
    offset_minutes: offset,
    channel: "in_app",
    message: offsetPhrase(offset, "Starts", event.all_day ? null : formatClock(start, viewer.timeZone)),
  });
  if (error) throw new Error(`Couldn't save the reminder: ${error.message}`);
  return "set";
}

/** The reminder offset currently set on a task or event, if any. */
export async function currentReminderOffset(supabase: SupabaseServerClient, entityType: "task" | "event", entityId: string) {
  const { data } = await supabase
    .from("reminders")
    .select("offset_minutes")
    .eq("entity_type", entityType)
    .eq("entity_id", entityId)
    .is("dismissed_at", null)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data?.offset_minutes ?? null;
}

export const REMINDER_NOTE = {
  past: "The reminder time has already passed, so no reminder was set.",
};
