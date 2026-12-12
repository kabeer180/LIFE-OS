"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getViewer } from "@/lib/auth/session";
import { addDays, todayInZone } from "@/lib/time/zone";
import { fieldErrorsOf, type ActionState } from "@/lib/validation/schemas";
import { habitSchema } from "@/lib/validation/planning";
import { logActivity } from "../activity";

function revalidate() {
  revalidatePath("/", "layout");
}

/** How far back a habit can be logged or corrected. */
const BACKFILL_DAYS = 60;

/** Marks a habit done for today (or undoes it). Today is computed in the user's time zone. */
export async function toggleHabitToday(input: { habitId: string; done: boolean }): Promise<ActionState> {
  const viewer = await getViewer();
  const parsed = z.object({ habitId: z.uuid(), done: z.boolean() }).safeParse(input);
  if (!parsed.success) return { ok: false, message: "That habit update was not valid." };
  return applyLog(viewer.timeZone, parsed.data.habitId, todayInZone(viewer.timeZone), parsed.data.done ? "done" : "clear");
}

const logInput = z.object({
  habitId: z.uuid(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  action: z.enum(["done", "increment", "decrement", "skip", "clear"]),
});

/**
 * Records a habit for a day: complete it, count one more or one fewer, mark a
 * planned rest day (skip), or clear the day. Days in the future and more than
 * 60 days back are refused.
 */
export async function logHabit(input: z.input<typeof logInput>): Promise<ActionState> {
  const viewer = await getViewer();
  const parsed = logInput.safeParse(input);
  if (!parsed.success) return { ok: false, message: "That habit update was not valid." };
  const today = todayInZone(viewer.timeZone);
  if (parsed.data.date > today) return { ok: false, message: "You can't log a day that hasn't happened yet." };
  if (parsed.data.date < addDays(today, -BACKFILL_DAYS)) return { ok: false, message: `Only the last ${BACKFILL_DAYS} days can be changed.` };
  return applyLog(viewer.timeZone, parsed.data.habitId, parsed.data.date, parsed.data.action);
}

async function applyLog(
  _tz: string,
  habitId: string,
  date: string,
  action: "done" | "increment" | "decrement" | "skip" | "clear",
): Promise<ActionState> {
  const supabase = await createClient();
  const { data: habit } = await supabase.from("habits").select("id, name, target_count, cadence").eq("id", habitId).maybeSingle();
  if (!habit) return { ok: false, message: "That habit no longer exists." };
  const { data: existing } = await supabase
    .from("habit_logs")
    .select("id, count, kind")
    .eq("habit_id", habit.id)
    .eq("log_date", date)
    .maybeSingle();
  const doneCount = existing?.kind === "done" ? existing.count : 0;

  let next: { count: number; kind: "done" | "skip" } | null;
  switch (action) {
    case "done":
      next = { count: habit.cadence === "daily" ? Math.max(doneCount, habit.target_count) : Math.max(doneCount, 1), kind: "done" };
      break;
    case "increment":
      next = { count: Math.min(doneCount + 1, 100), kind: "done" };
      break;
    case "decrement":
      next = doneCount > 1 ? { count: doneCount - 1, kind: "done" } : null;
      break;
    case "skip":
      next = { count: 1, kind: "skip" };
      break;
    case "clear":
      next = null;
      break;
  }

  if (next) {
    const { error } = await supabase
      .from("habit_logs")
      .upsert({ habit_id: habit.id, log_date: date, count: next.count, kind: next.kind }, { onConflict: "habit_id,log_date" });
    if (error) return { ok: false, message: `Couldn't log the habit: ${error.message}` };
  } else if (existing) {
    const { error } = await supabase.from("habit_logs").delete().eq("id", existing.id);
    if (error) return { ok: false, message: `Couldn't update the habit: ${error.message}` };
  }

  const verb = next?.kind === "skip" ? "habit.skipped" : next ? "habit.logged" : "habit.unlogged";
  await logActivity(supabase, {
    action: verb,
    entity_type: "habit",
    entity_id: habit.id,
    summary: habit.name,
    metadata: { date, count: next?.count ?? 0 },
  });
  revalidate();
  return { ok: true };
}

export async function createHabit(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await getViewer();
  const parsed = habitSchema.safeParse({ ...Object.fromEntries(formData), weekdays: formData.getAll("weekdays").map(String) });
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsOf(parsed.error) };
  const supabase = await createClient();
  const { data: last } = await supabase.from("habits").select("position").order("position", { ascending: false }).limit(1).maybeSingle();
  const v = parsed.data;
  const { data, error } = await supabase
    .from("habits")
    .insert({ ...v, weekdays: v.cadence === "daily" ? v.weekdays : [], position: (last?.position ?? 0) + 1 })
    .select("id, name")
    .single();
  if (error) return { ok: false, message: `Couldn't create the habit: ${error.message}` };
  await logActivity(supabase, { action: "habit.created", entity_type: "habit", entity_id: data.id, summary: data.name });
  revalidate();
  return { ok: true, message: `Added “${data.name}”.` };
}

export async function updateHabit(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await getViewer();
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) return { ok: false, message: "That habit could not be identified." };
  const parsed = habitSchema.safeParse({ ...Object.fromEntries(formData), weekdays: formData.getAll("weekdays").map(String) });
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsOf(parsed.error) };
  const v = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("habits")
    .update({ ...v, weekdays: v.cadence === "daily" ? v.weekdays : [] })
    .eq("id", id.data)
    .select("id, name")
    .maybeSingle();
  if (error) return { ok: false, message: `Couldn't save the habit: ${error.message}` };
  if (!data) return { ok: false, message: "That habit no longer exists." };
  await logActivity(supabase, { action: "habit.updated", entity_type: "habit", entity_id: data.id, summary: data.name });
  revalidate();
  return { ok: true, message: `Saved “${data.name}”.` };
}

/** Archiving hides a habit from Home and stops its reminders; its history is kept. */
export async function setHabitArchived(input: { id: string; archived: boolean }): Promise<ActionState> {
  await getViewer();
  const parsed = z.object({ id: z.uuid(), archived: z.boolean() }).safeParse(input);
  if (!parsed.success) return { ok: false, message: "That habit update was not valid." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("habits")
    .update({ archived_at: parsed.data.archived ? new Date().toISOString() : null })
    .eq("id", parsed.data.id)
    .select("id, name")
    .maybeSingle();
  if (error) return { ok: false, message: `Couldn't update the habit: ${error.message}` };
  if (!data) return { ok: false, message: "That habit no longer exists." };
  await logActivity(supabase, {
    action: parsed.data.archived ? "habit.archived" : "habit.restored",
    entity_type: "habit",
    entity_id: data.id,
    summary: data.name,
  });
  revalidate();
  return { ok: true, message: parsed.data.archived ? `Archived “${data.name}”. Its history is kept.` : `Restored “${data.name}”.` };
}

/** Permanently deletes a habit and its history, after the user confirms. */
export async function deleteHabit(input: { id: string }): Promise<ActionState> {
  await getViewer();
  const parsed = z.object({ id: z.uuid() }).safeParse(input);
  if (!parsed.success) return { ok: false, message: "That habit id was not valid." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("habits").delete().eq("id", parsed.data.id).select("id, name").maybeSingle();
  if (error) return { ok: false, message: `Couldn't delete the habit: ${error.message}` };
  if (!data) return { ok: false, message: "That habit no longer exists." };
  await logActivity(supabase, { action: "habit.deleted", entity_type: "habit", entity_id: data.id, summary: data.name });
  revalidate();
  return { ok: true, message: `Deleted “${data.name}” and its history.` };
}
