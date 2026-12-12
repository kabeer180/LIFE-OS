"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getViewer } from "@/lib/auth/session";
import { addDays, dayBoundsUtc, minutesOfDayInZone, timeToMinutes, todayInZone, zonedTimeToUtc } from "@/lib/time/zone";
import { autoSchedule, freeSlots, type Interval } from "@/lib/planning/schedule";
import type { ActionState } from "@/lib/validation/schemas";
import { planSchema, shutdownSchema } from "@/lib/validation/planning";
import { loadOccurrences } from "../queries/calendar";
import { logActivity } from "../activity";

function revalidate() {
  revalidatePath("/", "layout");
}

const PLAN_AHEAD_DAYS = 14;

function planDateProblem(date: string, today: string) {
  if (date < addDays(today, -1)) return "Plans can only be made for yesterday, today or the next two weeks.";
  if (date > addDays(today, PLAN_AHEAD_DAYS)) return "Plans can only be made up to two weeks ahead.";
  return null;
}

/**
 * Saves the morning plan: up to five top tasks (in order) and an intention.
 * Chosen tasks are scheduled for that day so they show up in Today.
 */
export async function savePlan(input: z.input<typeof planSchema>): Promise<ActionState> {
  const viewer = await getViewer();
  const parsed = planSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "That plan was not valid." };
  const { date, intention } = parsed.data;
  const problem = planDateProblem(date, todayInZone(viewer.timeZone));
  if (problem) return { ok: false, message: problem };

  const ids = Array.from(new Set(parsed.data.top_task_ids));
  const supabase = await createClient();
  let found: { id: string; scheduled_date: string | null }[] = [];
  if (ids.length) {
    const { data, error } = await supabase.from("tasks").select("id, scheduled_date").in("id", ids).in("status", ["todo", "in_progress"]);
    if (error) return { ok: false, message: `Couldn't check your tasks: ${error.message}` };
    found = data;
  }
  const keep = ids.filter((id) => found.some((t) => t.id === id));

  const { error } = await supabase
    .from("daily_plans")
    .upsert({ plan_date: date, top_task_ids: keep, intention, planned_at: new Date().toISOString() }, { onConflict: "user_id,plan_date" });
  if (error) return { ok: false, message: `Couldn't save the plan: ${error.message}` };

  const toSchedule = found.filter((t) => t.scheduled_date !== date).map((t) => t.id);
  if (toSchedule.length) {
    const { error: scheduleError } = await supabase.from("tasks").update({ scheduled_date: date }).in("id", toSchedule);
    if (scheduleError) return { ok: false, message: `Saved the plan, but couldn't schedule its tasks: ${scheduleError.message}` };
  }

  await logActivity(supabase, {
    action: "plan.saved",
    entity_type: "daily_plan",
    summary: `Planned ${date}: ${keep.length} top ${keep.length === 1 ? "task" : "tasks"}`,
    metadata: { date, tasks: keep.length },
  });
  revalidate();
  return {
    ok: true,
    message: keep.length < ids.length ? "Plan saved. Tasks that were finished or deleted were left out." : "Plan saved.",
  };
}

const autoInput = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  taskIds: z.array(z.uuid()).min(1, "Choose at least one task.").max(20),
});

export type AutoScheduleResult = ActionState & { placed?: number; unplaced?: string[] };

/**
 * Blocks time for the given tasks, in order, in the free gaps of the day
 * (between the user's day start and end, after now for today). Tasks that
 * already have a block that day are left alone. Each block is a focus event
 * linked to its task, so it can be moved or deleted like any event.
 */
export async function autoScheduleDay(input: z.input<typeof autoInput>): Promise<AutoScheduleResult> {
  const viewer = await getViewer();
  const parsed = autoInput.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "That request was not valid." };
  const tz = viewer.timeZone;
  const now = new Date();
  const today = todayInZone(tz, now);
  const { date } = parsed.data;
  if (date < today) return { ok: false, message: "You can't block time on a day that has passed." };
  if (date > addDays(today, PLAN_AHEAD_DAYS)) return { ok: false, message: "Time can only be blocked up to two weeks ahead." };

  const supabase = await createClient();
  const ids = Array.from(new Set(parsed.data.taskIds));
  const { data: tasks, error: taskError } = await supabase
    .from("tasks")
    .select("id, title, estimate_minutes, project_id")
    .in("id", ids)
    .in("status", ["todo", "in_progress"]);
  if (taskError) return { ok: false, message: `Couldn't load the tasks: ${taskError.message}` };

  const { start: dayStart, end: dayEnd } = dayBoundsUtc(date, tz);
  let occurrences;
  try {
    occurrences = await loadOccurrences(supabase, dayStart, dayEnd, tz);
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "Couldn't load your calendar." };
  }

  const alreadyBlocked = new Set(occurrences.filter((o) => o.task_id).map((o) => o.task_id as string));
  const ordered = ids
    .map((id) => tasks.find((t) => t.id === id))
    .filter((t): t is NonNullable<typeof t> => !!t && !alreadyBlocked.has(t.id));
  if (!ordered.length) {
    return { ok: true, placed: 0, unplaced: [], message: "Those tasks already have time blocked, or are finished." };
  }

  const startMs = dayStart.getTime();
  const endMs = dayEnd.getTime();
  const busy: Interval[] = occurrences
    .filter((o) => !o.all_day)
    .map((o) => ({
      start: o.start <= startMs ? 0 : minutesOfDayInZone(new Date(o.start), tz),
      end: o.end >= endMs ? 24 * 60 : minutesOfDayInZone(new Date(o.end), tz),
    }));

  let windowStart = timeToMinutes(viewer.profile.day_starts_at);
  const windowEnd = timeToMinutes(viewer.profile.day_ends_at);
  if (date === today) windowStart = Math.max(windowStart, minutesOfDayInZone(now, tz) + 5);
  const slots = freeSlots(windowStart, windowEnd, busy);
  const { placed, unplaced } = autoSchedule(
    ordered.map((t) => ({ id: t.id, minutes: t.estimate_minutes })),
    slots,
  );

  if (placed.length) {
    const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
    const rows = placed.map((p) => {
      const task = ordered.find((t) => t.id === p.id)!;
      return {
        title: task.title,
        category: "focus",
        starts_at: zonedTimeToUtc(date, hhmm(p.start), tz).toISOString(),
        ends_at: zonedTimeToUtc(date, hhmm(p.end), tz).toISOString(),
        task_id: task.id,
        project_id: task.project_id,
        source: "manual",
      };
    });
    const { error } = await supabase.from("calendar_events").insert(rows);
    if (error) return { ok: false, message: `Couldn't block the time: ${error.message}` };
    await supabase.from("tasks").update({ scheduled_date: date }).in("id", placed.map((p) => p.id));
    await logActivity(supabase, {
      action: "plan.auto_scheduled",
      entity_type: "daily_plan",
      summary: `Blocked time for ${placed.length} ${placed.length === 1 ? "task" : "tasks"} on ${date}`,
      metadata: { date, placed: placed.length, unplaced: unplaced.length },
    });
  }
  revalidate();

  const unplacedTitles = unplaced.map((id) => ordered.find((t) => t.id === id)?.title ?? "A task");
  const message = !placed.length
    ? "There's no free time left in your day for these tasks."
    : unplaced.length
      ? `Blocked ${placed.length}; ${unplaced.length} didn't fit in your free time.`
      : `Blocked time for ${placed.length} ${placed.length === 1 ? "task" : "tasks"}.`;
  return { ok: placed.length > 0, placed: placed.length, unplaced: unplacedTitles, message };
}

/**
 * Ends the day: records wins, reflection, energy and mood, and moves each
 * unfinished task as the user chose (to tomorrow, back to unplanned, or kept).
 */
export async function shutdownDay(input: z.input<typeof shutdownSchema>): Promise<ActionState> {
  const viewer = await getViewer();
  const parsed = shutdownSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "That shutdown was not valid." };
  const v = parsed.data;
  const problem = planDateProblem(v.date, todayInZone(viewer.timeZone));
  if (problem) return { ok: false, message: problem };

  const supabase = await createClient();
  const tomorrow = addDays(v.date, 1);
  const moveIds = v.moves.filter((m) => m.action === "tomorrow").map((m) => m.id);
  const unplanIds = v.moves.filter((m) => m.action === "unplan").map((m) => m.id);

  if (moveIds.length) {
    const { data: moving, error } = await supabase
      .from("tasks")
      .select("id, due_date")
      .in("id", moveIds)
      .in("status", ["todo", "in_progress"]);
    if (error) return { ok: false, message: `Couldn't move your tasks: ${error.message}` };
    // A task due today or earlier that the user moves to tomorrow is now due tomorrow.
    const dueToo = moving.filter((t) => t.due_date && t.due_date <= v.date).map((t) => t.id);
    const planOnly = moving.filter((t) => !dueToo.includes(t.id)).map((t) => t.id);
    if (dueToo.length) {
      const { error: e1 } = await supabase.from("tasks").update({ scheduled_date: tomorrow, due_date: tomorrow }).in("id", dueToo);
      if (e1) return { ok: false, message: `Couldn't move your tasks: ${e1.message}` };
    }
    if (planOnly.length) {
      const { error: e2 } = await supabase.from("tasks").update({ scheduled_date: tomorrow }).in("id", planOnly);
      if (e2) return { ok: false, message: `Couldn't move your tasks: ${e2.message}` };
    }
  }
  if (unplanIds.length) {
    const { error } = await supabase.from("tasks").update({ scheduled_date: null }).in("id", unplanIds).in("status", ["todo", "in_progress"]);
    if (error) return { ok: false, message: `Couldn't update your tasks: ${error.message}` };
  }

  const { error } = await supabase.from("daily_plans").upsert(
    {
      plan_date: v.date,
      wins: v.wins,
      reflection: v.reflection,
      energy: v.energy,
      mood: v.mood,
      shutdown_at: new Date().toISOString(),
    },
    { onConflict: "user_id,plan_date" },
  );
  if (error) return { ok: false, message: `Couldn't save your shutdown: ${error.message}` };

  await logActivity(supabase, {
    action: "plan.shutdown",
    entity_type: "daily_plan",
    summary: `Shut down ${v.date}`,
    metadata: { date: v.date, moved: moveIds.length, unplanned: unplanIds.length },
  });
  revalidate();
  return {
    ok: true,
    message: moveIds.length ? `Day closed. ${moveIds.length} ${moveIds.length === 1 ? "task moves" : "tasks move"} to tomorrow.` : "Day closed.",
  };
}
