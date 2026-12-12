"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getViewer } from "@/lib/auth/session";
import { fieldErrorsOf, taskCreateSchema, taskUpdateSchema, type ActionState, type TaskInput } from "@/lib/validation/schemas";
import { nextOccurrence, parseRule } from "@/lib/recurrence";
import { addDays, daysBetween, relativeDayLabel, todayInZone, zonedTimeToUtc } from "@/lib/time/zone";
import { logActivity } from "../activity";
import { currentReminderOffset, REMINDER_NOTE, syncTaskReminder } from "../reminders";

const TASK_COLUMNS =
  "id, project_id, goal_id, milestone_id, parent_task_id, title, notes, status, priority, due_date, due_time, scheduled_date, estimate_minutes, actual_minutes, recurrence_rule, recurrence_source_id, tags, position, source, completed_at, created_at";

function revalidate() {
  revalidatePath("/", "layout");
}

function taskFields(v: TaskInput) {
  return {
    title: v.title,
    notes: v.notes ?? null,
    priority: v.priority,
    due_date: v.due_date ?? null,
    due_time: v.due_date ? (v.due_time ?? null) : null,
    scheduled_date: v.scheduled_date ?? null,
    estimate_minutes: v.estimate_minutes,
    project_id: v.project_id,
    goal_id: v.goal_id,
    tags: v.tags,
    recurrence_rule: v.recurrence_rule,
  };
}

function formInput(formData: FormData) {
  const raw = Object.fromEntries(formData);
  // Tags may arrive as repeated fields from chip inputs.
  const tags = formData.getAll("tags").map(String);
  return { ...raw, tags: tags.length > 1 ? tags : raw.tags };
}

export async function createTask(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const viewer = await getViewer();
  const parsed = taskCreateSchema.safeParse(formInput(formData));
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsOf(parsed.error) };

  const v = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("tasks")
    .insert({ ...taskFields(v), parent_task_id: v.parent_task_id, status: v.status ?? "todo", source: "manual" })
    .select("id, title, due_date, due_time")
    .single();
  if (error) return { ok: false, message: `Couldn't create the task: ${friendlyDbError(error.message)}` };

  let note = "";
  if (v.remind != null) {
    const r = await syncTaskReminder(supabase, viewer, data, v.remind).catch((e: Error) => e.message);
    if (r === "past") note = ` ${REMINDER_NOTE.past}`;
    else if (r !== "set") note = ` ${r}`;
  }

  await logActivity(supabase, {
    action: v.parent_task_id ? "task.subtask_added" : "task.created",
    entity_type: "task",
    entity_id: data.id,
    summary: data.title,
  });
  revalidate();
  return { ok: true, message: `Added “${data.title}”.${note}` };
}

export async function updateTask(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const viewer = await getViewer();
  const parsed = taskUpdateSchema.safeParse(formInput(formData));
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsOf(parsed.error) };

  const { id, ...v } = parsed.data;
  if (v.parent_task_id === id) return { ok: false, message: "A task can't be its own subtask." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("tasks")
    .update({ ...taskFields(v), ...(v.status ? { status: v.status } : {}) })
    .eq("id", id)
    .select("id, title, due_date, due_time")
    .maybeSingle();
  if (error) return { ok: false, message: `Couldn't save the task: ${friendlyDbError(error.message)}` };
  if (!data) return { ok: false, message: "That task no longer exists." };

  let note = "";
  const previous = await currentReminderOffset(supabase, "task", id);
  if (v.remind != null || previous != null) {
    const r = await syncTaskReminder(supabase, viewer, data, v.remind).catch((e: Error) => e.message);
    if (r === "past" && v.remind != null) note = ` ${REMINDER_NOTE.past}`;
    else if (r !== "set" && r !== "cleared" && r !== "past") note = ` ${r}`;
  }

  await logActivity(supabase, { action: "task.updated", entity_type: "task", entity_id: id, summary: data.title });
  revalidate();
  return { ok: true, message: `Saved “${data.title}”.${note}` };
}

const statusInput = z.object({
  id: z.uuid(),
  status: z.enum(["todo", "in_progress", "done", "cancelled"]),
});

export type StatusResult = ActionState & { nextId?: string | null };

export async function setTaskStatus(input: { id: string; status: string }): Promise<StatusResult> {
  const viewer = await getViewer();
  const parsed = statusInput.safeParse(input);
  if (!parsed.success) return { ok: false, message: "That task update was not valid." };
  const { id, status } = parsed.data;

  const supabase = await createClient();
  const { data: task, error: readError } = await supabase
    .from("tasks")
    .select("id, title, status, recurrence_rule, due_date, due_time, scheduled_date")
    .eq("id", id)
    .maybeSingle();
  if (readError) return { ok: false, message: `Couldn't update the task: ${readError.message}` };
  if (!task) return { ok: false, message: "That task no longer exists." };
  if (task.status === status) return { ok: true };

  if (status === "done") {
    const today = todayInZone(viewer.timeZone);
    let nextDue: string | null = null;
    let nextScheduled: string | null = null;
    const rule = parseRule(task.recurrence_rule);
    if (rule) {
      const anchor = task.due_date ?? task.scheduled_date ?? today;
      const next = nextOccurrence(rule, anchor, today);
      if (next) {
        const shift = daysBetween(anchor, next);
        nextDue = task.due_date ? addDays(task.due_date, shift) : null;
        nextScheduled = task.scheduled_date ? addDays(task.scheduled_date, shift) : null;
        if (!nextDue && !nextScheduled) nextDue = next;
      }
    }

    const offset = rule ? await currentReminderOffset(supabase, "task", id) : null;
    const { data: nextId, error } = await supabase.rpc("complete_task", {
      p_task_id: id,
      p_next_due: nextDue,
      p_next_scheduled: nextScheduled,
    });
    if (error) return { ok: false, message: `Couldn't complete the task: ${error.message}` };

    await logActivity(supabase, { action: "task.completed", entity_type: "task", entity_id: id, summary: task.title });
    let message = `Completed “${task.title}”.`;
    if (nextId) {
      await logActivity(supabase, {
        action: "task.recurred",
        entity_type: "task",
        entity_id: nextId,
        summary: task.title,
        actor: "system",
      });
      const when = nextDue ?? nextScheduled;
      message += when ? ` Next one: ${relativeDayLabel(when, today)}.` : "";
      if (offset != null && nextDue) {
        await syncTaskReminder(supabase, viewer, { id: nextId, due_date: nextDue, due_time: task.due_time }, offset).catch(() => null);
      }
    } else if (rule && !nextDue && !nextScheduled) {
      message += " That was the last one in the series.";
    }
    revalidate();
    return { ok: true, message, nextId };
  }

  if (task.status === "done") {
    const { data: removed, error } = await supabase.rpc("reopen_task", { p_task_id: id });
    if (error) return { ok: false, message: `Couldn't reopen the task: ${error.message}` };
    if (status !== "todo") {
      const { error: statusError } = await supabase.from("tasks").update({ status }).eq("id", id);
      if (statusError) return { ok: false, message: `Couldn't update the task: ${statusError.message}` };
    }
    await logActivity(supabase, { action: "task.reopened", entity_type: "task", entity_id: id, summary: task.title });
    revalidate();
    return { ok: true, message: removed ? `Reopened “${task.title}”. The next repeat was removed.` : `Reopened “${task.title}”.` };
  }

  const { error } = await supabase.from("tasks").update({ status }).eq("id", id);
  if (error) return { ok: false, message: `Couldn't update the task: ${error.message}` };
  await logActivity(supabase, { action: `task.${status}`, entity_type: "task", entity_id: id, summary: task.title });
  revalidate();
  return { ok: true };
}

// -----------------------------------------------------------------------------
// Delete with undo: the deleted rows are returned so the client can restore them.
// -----------------------------------------------------------------------------

const snapshotTask = z.object({
  id: z.uuid(),
  project_id: z.uuid().nullable(),
  goal_id: z.uuid().nullable(),
  milestone_id: z.uuid().nullable(),
  parent_task_id: z.uuid().nullable(),
  title: z.string().min(1).max(500),
  notes: z.string().max(20000).nullable(),
  status: z.enum(["todo", "in_progress", "done", "cancelled"]),
  priority: z.number().int().min(1).max(4),
  due_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  due_time: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/).nullable(),
  scheduled_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  estimate_minutes: z.number().int().min(1).max(10080).nullable(),
  actual_minutes: z.number().int().min(0).max(100000).nullable(),
  recurrence_rule: z.string().max(200).nullable(),
  recurrence_source_id: z.uuid().nullable(),
  tags: z.array(z.string().max(40)).max(20),
  position: z.number(),
  source: z.enum(["manual", "assistant", "automation", "import"]),
  completed_at: z.string().nullable(),
  created_at: z.string(),
});

const snapshotChecklist = z.object({
  id: z.uuid(),
  task_id: z.uuid(),
  content: z.string().min(1).max(500),
  is_done: z.boolean(),
  position: z.number(),
});

const taskSnapshot = z.object({
  task: snapshotTask,
  subtasks: z.array(snapshotTask).max(200),
  checklist: z.array(snapshotChecklist).max(1000),
});

export type TaskSnapshot = z.infer<typeof taskSnapshot>;

export async function deleteTask(input: { id: string }): Promise<ActionState & { undo?: TaskSnapshot }> {
  await getViewer();
  const parsed = z.object({ id: z.uuid() }).safeParse(input);
  if (!parsed.success) return { ok: false, message: "That task id was not valid." };

  const supabase = await createClient();
  const [taskRes, subRes] = await Promise.all([
    supabase.from("tasks").select(TASK_COLUMNS).eq("id", parsed.data.id).maybeSingle(),
    supabase.from("tasks").select(TASK_COLUMNS).eq("parent_task_id", parsed.data.id).limit(200),
  ]);
  if (taskRes.error || subRes.error) return { ok: false, message: `Couldn't delete the task: ${(taskRes.error ?? subRes.error)!.message}` };
  if (!taskRes.data) return { ok: false, message: "That task no longer exists." };

  const ids = [parsed.data.id, ...(subRes.data ?? []).map((s) => s.id)];
  const { data: checklist, error: checklistError } = await supabase
    .from("checklist_items")
    .select("id, task_id, content, is_done, position")
    .in("task_id", ids)
    .limit(1000);
  if (checklistError) return { ok: false, message: `Couldn't delete the task: ${checklistError.message}` };

  const { data, error } = await supabase.from("tasks").delete().eq("id", parsed.data.id).select("id, title").maybeSingle();
  if (error) return { ok: false, message: `Couldn't delete the task: ${error.message}` };
  if (!data) return { ok: false, message: "That task no longer exists." };

  await logActivity(supabase, { action: "task.deleted", entity_type: "task", entity_id: data.id, summary: data.title });
  revalidate();

  const snapshot = taskSnapshot.safeParse({ task: taskRes.data, subtasks: subRes.data ?? [], checklist: checklist ?? [] });
  return { ok: true, message: `Deleted “${data.title}”.`, undo: snapshot.success ? snapshot.data : undefined };
}

export async function restoreTask(input: TaskSnapshot): Promise<ActionState> {
  await getViewer();
  const parsed = taskSnapshot.safeParse(input);
  if (!parsed.success) return { ok: false, message: "That task can't be restored." };
  const { task, subtasks, checklist } = parsed.data;
  if (subtasks.some((s) => s.parent_task_id !== task.id) || checklist.some((c) => ![task.id, ...subtasks.map((s) => s.id)].includes(c.task_id))) {
    return { ok: false, message: "That task can't be restored." };
  }

  const supabase = await createClient();
  // Links to things deleted in the meantime are dropped rather than failing the restore.
  const live = async (table: "projects" | "goals" | "milestones" | "tasks", id: string | null) => {
    if (!id) return null;
    const { data } = await supabase.from(table).select("id").eq("id", id).maybeSingle();
    return data ? id : null;
  };
  const links = {
    project_id: await live("projects", task.project_id),
    goal_id: await live("goals", task.goal_id),
    milestone_id: await live("milestones", task.milestone_id),
    parent_task_id: await live("tasks", task.parent_task_id),
    recurrence_source_id: await live("tasks", task.recurrence_source_id),
  };

  const { error } = await supabase.from("tasks").insert({ ...task, ...links });
  if (error) return { ok: false, message: `Couldn't restore the task: ${error.message}` };
  if (subtasks.length) {
    const { error: subError } = await supabase
      .from("tasks")
      .insert(subtasks.map((s) => ({ ...s, project_id: links.project_id, goal_id: null, milestone_id: null, recurrence_source_id: null })));
    if (subError) return { ok: false, message: `Restored the task, but not its subtasks: ${subError.message}` };
  }
  if (checklist.length) {
    const { error: listError } = await supabase.from("checklist_items").insert(checklist);
    if (listError) return { ok: false, message: `Restored the task, but not its checklist: ${listError.message}` };
  }

  await logActivity(supabase, { action: "task.restored", entity_type: "task", entity_id: task.id, summary: task.title });
  revalidate();
  return { ok: true, message: `Restored “${task.title}”.` };
}

// -----------------------------------------------------------------------------
// Rescheduling
// -----------------------------------------------------------------------------

const snoozeInput = z.object({
  id: z.uuid(),
  field: z.enum(["due_date", "scheduled_date"]),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
});

/** Moves a task's deadline or planned day. Clearing a deadline also clears its time. */
export async function rescheduleTask(input: { id: string; field: "due_date" | "scheduled_date"; date: string | null }): Promise<ActionState> {
  const viewer = await getViewer();
  const parsed = snoozeInput.safeParse(input);
  if (!parsed.success) return { ok: false, message: "That date was not valid." };
  const { id, field, date } = parsed.data;

  const supabase = await createClient();
  const { data: task } = await supabase.from("tasks").select("id, title, due_time, recurrence_rule, scheduled_date, due_date").eq("id", id).maybeSingle();
  if (!task) return { ok: false, message: "That task no longer exists." };
  if (field === "due_date" && !date && task.recurrence_rule && !task.scheduled_date) {
    return { ok: false, message: "A repeating task needs a date. Stop the repeat first." };
  }

  const patch = field === "due_date" ? { due_date: date, ...(date ? {} : { due_time: null }) } : { scheduled_date: date };
  const { data, error } = await supabase.from("tasks").update(patch).eq("id", id).select("id, title, due_date, due_time").maybeSingle();
  if (error) return { ok: false, message: `Couldn't move the task: ${error.message}` };
  if (!data) return { ok: false, message: "That task no longer exists." };

  if (field === "due_date") {
    const offset = await currentReminderOffset(supabase, "task", id);
    if (offset != null) await syncTaskReminder(supabase, viewer, data, date ? offset : null).catch(() => null);
  }

  const today = todayInZone(viewer.timeZone);
  await logActivity(supabase, {
    action: "task.rescheduled",
    entity_type: "task",
    entity_id: id,
    summary: data.title,
    metadata: { field, date },
  });
  revalidate();
  const label = date ? relativeDayLabel(date, today) : null;
  return {
    ok: true,
    message: field === "due_date" ? (label ? `Moved “${data.title}” to ${label}.` : `Removed the deadline from “${data.title}”.`) : label ? `Planned “${data.title}” for ${label}.` : `Unplanned “${data.title}”.`,
  };
}

// -----------------------------------------------------------------------------
// Subtasks and checklists
// -----------------------------------------------------------------------------

export async function addSubtask(input: { parentId: string; title: string }): Promise<ActionState> {
  await getViewer();
  const parsed = z.object({ parentId: z.uuid(), title: z.string().trim().min(1, "Give the subtask a title.").max(500) }).safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "That subtask was not valid." };

  const supabase = await createClient();
  const { data: parent } = await supabase.from("tasks").select("id, project_id, parent_task_id").eq("id", parsed.data.parentId).maybeSingle();
  if (!parent) return { ok: false, message: "That task no longer exists." };
  if (parent.parent_task_id) return { ok: false, message: "Subtasks can't have their own subtasks. Use a checklist instead." };

  const { data, error } = await supabase
    .from("tasks")
    .insert({ title: parsed.data.title, parent_task_id: parent.id, project_id: parent.project_id, source: "manual" })
    .select("id, title")
    .single();
  if (error) return { ok: false, message: `Couldn't add the subtask: ${error.message}` };
  await logActivity(supabase, { action: "task.subtask_added", entity_type: "task", entity_id: data.id, summary: data.title });
  revalidate();
  return { ok: true };
}

export async function addChecklistItem(input: { taskId: string; content: string }): Promise<ActionState> {
  await getViewer();
  const parsed = z.object({ taskId: z.uuid(), content: z.string().trim().min(1, "Write the step first.").max(500) }).safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "That step was not valid." };

  const supabase = await createClient();
  const { data: last } = await supabase
    .from("checklist_items")
    .select("position")
    .eq("task_id", parsed.data.taskId)
    .order("position", { ascending: false })
    .limit(1)
    .maybeSingle();
  const { error } = await supabase
    .from("checklist_items")
    .insert({ task_id: parsed.data.taskId, content: parsed.data.content, position: (last?.position ?? 0) + 1 });
  if (error) return { ok: false, message: `Couldn't add the step: ${friendlyDbError(error.message)}` };
  revalidate();
  return { ok: true };
}

export async function updateChecklistItem(input: { id: string; is_done?: boolean; content?: string }): Promise<ActionState> {
  await getViewer();
  const parsed = z
    .object({ id: z.uuid(), is_done: z.boolean().optional(), content: z.string().trim().min(1).max(500).optional() })
    .refine((v) => v.is_done !== undefined || v.content !== undefined)
    .safeParse(input);
  if (!parsed.success) return { ok: false, message: "That step update was not valid." };
  const { id, ...patch } = parsed.data;

  const supabase = await createClient();
  const { data, error } = await supabase.from("checklist_items").update(patch).eq("id", id).select("id").maybeSingle();
  if (error) return { ok: false, message: `Couldn't update the step: ${error.message}` };
  if (!data) return { ok: false, message: "That step no longer exists." };
  revalidate();
  return { ok: true };
}

export async function deleteChecklistItem(input: { id: string }): Promise<ActionState & { undo?: { task_id: string; content: string; is_done: boolean; position: number } }> {
  await getViewer();
  const parsed = z.object({ id: z.uuid() }).safeParse(input);
  if (!parsed.success) return { ok: false, message: "That step id was not valid." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("checklist_items")
    .delete()
    .eq("id", parsed.data.id)
    .select("task_id, content, is_done, position")
    .maybeSingle();
  if (error) return { ok: false, message: `Couldn't remove the step: ${error.message}` };
  if (!data) return { ok: false, message: "That step no longer exists." };
  await logActivity(supabase, { action: "checklist.removed", entity_type: "task", entity_id: data.task_id, summary: data.content });
  revalidate();
  return { ok: true, message: "Removed the step.", undo: data };
}

export async function restoreChecklistItem(input: { task_id: string; content: string; is_done: boolean; position: number }): Promise<ActionState> {
  await getViewer();
  const parsed = z
    .object({ task_id: z.uuid(), content: z.string().min(1).max(500), is_done: z.boolean(), position: z.number() })
    .safeParse(input);
  if (!parsed.success) return { ok: false, message: "That step can't be restored." };
  const supabase = await createClient();
  const { error } = await supabase.from("checklist_items").insert(parsed.data);
  if (error) return { ok: false, message: `Couldn't restore the step: ${error.message}` };
  revalidate();
  return { ok: true, message: "Restored the step." };
}

// -----------------------------------------------------------------------------
// Time-blocking: a task placed on the calendar becomes a focus event linked to it.
// -----------------------------------------------------------------------------

const blockInput = z.object({
  taskId: z.uuid(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  start: z.string().regex(/^\d{2}:\d{2}$/),
  minutes: z.number().int().min(5).max(720),
});

export async function scheduleTaskBlock(input: { taskId: string; date: string; start: string; minutes: number }): Promise<ActionState> {
  const viewer = await getViewer();
  const parsed = blockInput.safeParse(input);
  if (!parsed.success) return { ok: false, message: "That time block was not valid." };
  const { taskId, date, start, minutes } = parsed.data;
  const startMinute = Number(start.slice(0, 2)) * 60 + Number(start.slice(3));
  if (startMinute >= 24 * 60) return { ok: false, message: "That start time was not valid." };

  const supabase = await createClient();
  const { data: task } = await supabase.from("tasks").select("id, title, project_id, scheduled_date").eq("id", taskId).maybeSingle();
  if (!task) return { ok: false, message: "That task no longer exists." };

  const startsAt = zonedTimeToUtc(date, start, viewer.timeZone);
  const endsAt = new Date(startsAt.getTime() + minutes * 60_000);
  const { error } = await supabase.from("calendar_events").insert({
    title: task.title,
    category: "focus",
    starts_at: startsAt.toISOString(),
    ends_at: endsAt.toISOString(),
    task_id: task.id,
    project_id: task.project_id,
    source: "manual",
  });
  if (error) return { ok: false, message: `Couldn't block the time: ${error.message}` };

  if (!task.scheduled_date || task.scheduled_date !== date) {
    await supabase.from("tasks").update({ scheduled_date: date }).eq("id", task.id);
  }
  await logActivity(supabase, { action: "task.time_blocked", entity_type: "task", entity_id: task.id, summary: task.title, metadata: { date, start, minutes } });
  revalidate();
  return { ok: true, message: `Blocked ${start} for “${task.title}”.` };
}

function friendlyDbError(message: string) {
  if (/foreign key/i.test(message)) return "a linked project, goal or task no longer exists.";
  return message;
}
