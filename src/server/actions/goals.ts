"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getViewer } from "@/lib/auth/session";
import { fieldErrorsOf, type ActionState } from "@/lib/validation/schemas";
import { checkinSchema, goalSchema } from "@/lib/validation/planning";
import { addDays, todayInZone, weekdayOf } from "@/lib/time/zone";
import { logActivity } from "../activity";

function revalidate() {
  revalidatePath("/", "layout");
}

export async function createGoal(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await getViewer();
  const parsed = goalSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsOf(parsed.error) };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("goals")
    .insert({ ...parsed.data, completed_at: parsed.data.status === "completed" ? new Date().toISOString() : null })
    .select("id, title")
    .single();
  if (error) return { ok: false, message: `Couldn't create the goal: ${error.message}` };
  await logActivity(supabase, { action: "goal.created", entity_type: "goal", entity_id: data.id, summary: data.title });
  revalidate();
  redirect(`/goals/${data.id}`);
}

export async function updateGoal(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await getViewer();
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) return { ok: false, message: "That goal could not be identified." };
  const parsed = goalSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsOf(parsed.error) };
  if (parsed.data.parent_goal_id === id.data) return { ok: false, fieldErrors: { parent_goal_id: ["A goal can't be part of itself."] } };

  const supabase = await createClient();
  // Refuse a parent that sits below this goal: that would make a loop.
  let ancestor = parsed.data.parent_goal_id;
  for (let depth = 0; ancestor && depth < 25; depth++) {
    if (ancestor === id.data) return { ok: false, fieldErrors: { parent_goal_id: ["That goal is already part of this one."] } };
    const { data: up } = await supabase.from("goals").select("parent_goal_id").eq("id", ancestor).maybeSingle();
    ancestor = up?.parent_goal_id ?? null;
  }
  const { data: before } = await supabase.from("goals").select("status, metric_current, manual_progress").eq("id", id.data).maybeSingle();
  if (!before) return { ok: false, message: "That goal no longer exists." };
  const completed_at =
    parsed.data.status !== "completed" ? null : before.status === "completed" ? undefined : new Date().toISOString();
  const { data, error } = await supabase
    .from("goals")
    .update({ ...parsed.data, ...(completed_at === undefined ? {} : { completed_at }) })
    .eq("id", id.data).select("id, title, status").maybeSingle();
  if (error) return { ok: false, message: `Couldn't save the goal: ${error.message}` };
  if (!data) return { ok: false, message: "That goal no longer exists." };

  // A progress change made in the edit form is recorded like a check-in.
  const v = parsed.data;
  if (v.progress_mode === "metric" && v.metric_current != null && v.metric_current !== before.metric_current) {
    await supabase.from("goal_checkins").insert({ goal_id: data.id, value: v.metric_current });
  } else if (v.progress_mode === "manual" && v.manual_progress != null && v.manual_progress !== before.manual_progress) {
    await supabase.from("goal_checkins").insert({ goal_id: data.id, progress: v.manual_progress });
  }

  await logActivity(supabase, {
    action: data.status === "completed" && before.status !== "completed" ? "goal.completed" : "goal.updated",
    entity_type: "goal",
    entity_id: data.id,
    summary: data.title,
  });
  revalidate();
  return { ok: true, message: `Saved “${data.title}”.` };
}

export async function setGoalStatus(input: { id: string; status: string }): Promise<ActionState> {
  await getViewer();
  const parsed = z.object({ id: z.uuid(), status: z.enum(["active", "paused", "completed", "abandoned"]) }).safeParse(input);
  if (!parsed.success) return { ok: false, message: "That goal update was not valid." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("goals")
    .update({ status: parsed.data.status, completed_at: parsed.data.status === "completed" ? new Date().toISOString() : null })
    .eq("id", parsed.data.id).select("id, title").maybeSingle();
  if (error) return { ok: false, message: `Couldn't update the goal: ${error.message}` };
  if (!data) return { ok: false, message: "That goal no longer exists." };
  await logActivity(supabase, { action: `goal.${parsed.data.status}`, entity_type: "goal", entity_id: data.id, summary: data.title });
  revalidate();
  return { ok: true, message: `Marked “${data.title}” as ${parsed.data.status}.` };
}

/** Deletes a goal after confirmation. Linked tasks, projects and habits are kept and unlinked. */
export async function deleteGoal(input: { id: string }): Promise<ActionState> {
  await getViewer();
  const parsed = z.object({ id: z.uuid() }).safeParse(input);
  if (!parsed.success) return { ok: false, message: "That goal id was not valid." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("goals").delete().eq("id", parsed.data.id).select("id, title").maybeSingle();
  if (error) return { ok: false, message: `Couldn't delete the goal: ${error.message}` };
  if (!data) return { ok: false, message: "That goal no longer exists." };
  await logActivity(supabase, { action: "goal.deleted", entity_type: "goal", entity_id: data.id, summary: data.title });
  revalidate();
  return { ok: true, message: `Deleted “${data.title}”. Linked tasks, projects and habits were kept.` };
}

/** Logs progress on a goal: a new metric value, a new percentage, or a note. */
export async function checkInGoal(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await getViewer();
  const parsed = checkinSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsOf(parsed.error) };
  const v = parsed.data;
  const supabase = await createClient();
  const { data: goal } = await supabase.from("goals").select("id, title, progress_mode").eq("id", v.goal_id).maybeSingle();
  if (!goal) return { ok: false, message: "That goal no longer exists." };

  const { error } = await supabase.from("goal_checkins").insert(v);
  if (error) return { ok: false, message: `Couldn't log progress: ${error.message}` };

  const patch =
    goal.progress_mode === "metric" && v.value != null
      ? { metric_current: v.value }
      : goal.progress_mode === "manual" && v.progress != null
        ? { manual_progress: v.progress }
        : null;
  if (patch) {
    const { error: updateError } = await supabase.from("goals").update(patch).eq("id", goal.id);
    if (updateError) return { ok: false, message: `Logged the note, but couldn't update progress: ${updateError.message}` };
  }
  await logActivity(supabase, { action: "goal.checked_in", entity_type: "goal", entity_id: goal.id, summary: goal.title });
  revalidate();
  return { ok: true, message: "Progress logged." };
}

/** Adds a task linked to the goal, planned for this week (by the end of the user's week). */
export async function addWeeklyAction(input: { goalId: string; title: string }): Promise<ActionState> {
  const viewer = await getViewer();
  const parsed = z.object({ goalId: z.uuid(), title: z.string().trim().min(1, "Describe the action.").max(500) }).safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "That action was not valid." };
  const supabase = await createClient();
  const { data: goal } = await supabase.from("goals").select("id, title").eq("id", parsed.data.goalId).maybeSingle();
  if (!goal) return { ok: false, message: "That goal no longer exists." };

  const today = todayInZone(viewer.timeZone);
  const weekEnd = addDays(today, (viewer.profile.week_starts_on + 6 - weekdayOf(today) + 7) % 7);
  const { data, error } = await supabase
    .from("tasks")
    .insert({ title: parsed.data.title, goal_id: goal.id, due_date: weekEnd, priority: 3, source: "manual" })
    .select("id, title")
    .single();
  if (error) return { ok: false, message: `Couldn't add the action: ${error.message}` };
  await logActivity(supabase, { action: "task.created", entity_type: "task", entity_id: data.id, summary: data.title });
  revalidate();
  return { ok: true, message: `Added “${data.title}” for this week.` };
}
