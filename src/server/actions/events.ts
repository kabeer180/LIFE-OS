"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getViewer, type Viewer } from "@/lib/auth/session";
import { eventCreateSchema, fieldErrorsOf, type ActionState, type EventInput } from "@/lib/validation/schemas";
import { addDays, daysBetween, zonedTimeToUtc } from "@/lib/time/zone";
import { formatRule, parseRule } from "@/lib/recurrence";
import { localDate } from "@/lib/calendar/expand";
import { logActivity } from "../activity";
import { REMINDER_NOTE, syncEventReminder } from "../reminders";

const EVENT_COLUMNS =
  "id, task_id, project_id, title, description, location, category, starts_at, ends_at, all_day, recurrence_rule, recurrence_exceptions, color, source, created_at";

function revalidate() {
  revalidatePath("/", "layout");
}

function instants(v: EventInput, tz: string) {
  if (v.all_day) {
    const last = v.end_date && v.end_date >= v.date ? v.end_date : v.date;
    return { starts: zonedTimeToUtc(v.date, "00:00", tz), ends: zonedTimeToUtc(addDays(last, 1), "00:00", tz) };
  }
  return { starts: zonedTimeToUtc(v.date, v.start_time!, tz), ends: zonedTimeToUtc(v.date, v.end_time!, tz) };
}

function eventFields(v: EventInput, viewer: Viewer) {
  const { starts, ends } = instants(v, viewer.timeZone);
  return {
    title: v.title,
    category: v.category,
    location: v.location ?? null,
    description: v.description ?? null,
    all_day: v.all_day,
    starts_at: starts.toISOString(),
    ends_at: ends.toISOString(),
    recurrence_rule: v.recurrence_rule,
  };
}

async function applyReminder(
  supabase: Awaited<ReturnType<typeof createClient>>,
  viewer: Viewer,
  row: { id: string; starts_at: string; all_day: boolean; recurrence_rule: string | null },
  remind: number | null,
) {
  // Reminders follow one-off events; a repeating event would need one per occurrence.
  if (row.recurrence_rule) return remind != null ? " Reminders aren't available for repeating events yet." : "";
  const r = await syncEventReminder(supabase, viewer, row, remind).catch((e: Error) => e.message);
  if (r === "past" && remind != null) return ` ${REMINDER_NOTE.past}`;
  if (r !== "set" && r !== "cleared" && r !== "past") return ` ${r}`;
  return "";
}

export async function createEvent(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const viewer = await getViewer();
  const parsed = eventCreateSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsOf(parsed.error) };

  const v = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("calendar_events")
    .insert({ ...eventFields(v, viewer), task_id: v.task_id, source: "manual" })
    .select("id, title, starts_at, all_day, recurrence_rule")
    .single();
  if (error) return { ok: false, message: `Couldn't add the event: ${error.message}` };

  const note = await applyReminder(supabase, viewer, data, v.remind);
  await logActivity(supabase, { action: "event.created", entity_type: "event", entity_id: data.id, summary: data.title });
  revalidate();
  return { ok: true, message: `Added “${data.title}” to your calendar.${note}` };
}

const scopeField = z.enum(["this", "following", "all"]).default("all");
const editMeta = z.object({
  id: z.uuid(),
  scope: scopeField,
  occurrence_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .or(z.literal("").transform(() => undefined)),
});

/** Edits an event. For a repeating event, `scope` picks this occurrence, this and later ones, or the whole series. */
export async function updateEvent(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const viewer = await getViewer();
  const raw = Object.fromEntries(formData);
  const meta = editMeta.safeParse(raw);
  if (!meta.success) return { ok: false, message: "That event could not be identified." };
  const parsed = eventCreateSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsOf(parsed.error) };

  const v = parsed.data;
  const { id, scope, occurrence_date } = meta.data;
  const supabase = await createClient();
  const { data: current, error: readError } = await supabase.from("calendar_events").select(EVENT_COLUMNS).eq("id", id).maybeSingle();
  if (readError) return { ok: false, message: `Couldn't save the event: ${readError.message}` };
  if (!current) return { ok: false, message: "That event no longer exists." };

  const rule = parseRule(current.recurrence_rule);
  const anchor = localDate(Date.parse(current.starts_at), viewer.timeZone);
  const occurrence = occurrence_date ?? anchor;

  // One-off events, or the whole series.
  if (!rule || scope === "all" || (scope === "following" && occurrence <= anchor)) {
    let fields = eventFields(v, viewer);
    if (rule && occurrence !== anchor) {
      // Editing the series from a later occurrence: shift the series by the same number of days.
      const shifted = { ...v, date: addDays(anchor, daysBetween(occurrence, v.date)), end_date: v.end_date ? addDays(anchor, daysBetween(occurrence, v.end_date)) : null };
      fields = eventFields(shifted, viewer);
    }
    const { data, error } = await supabase
      .from("calendar_events")
      .update(fields)
      .eq("id", id)
      .select("id, title, starts_at, all_day, recurrence_rule")
      .maybeSingle();
    if (error) return { ok: false, message: `Couldn't save the event: ${error.message}` };
    if (!data) return { ok: false, message: "That event no longer exists." };
    const note = await applyReminder(supabase, viewer, data, v.remind);
    await logActivity(supabase, { action: "event.updated", entity_type: "event", entity_id: id, summary: data.title });
    revalidate();
    return { ok: true, message: `Saved “${data.title}”.${note}` };
  }

  if (scope === "this") {
    const exceptions = [...new Set([...current.recurrence_exceptions, occurrence])].sort();
    const { error } = await supabase.from("calendar_events").update({ recurrence_exceptions: exceptions }).eq("id", id);
    if (error) return { ok: false, message: `Couldn't change this occurrence: ${error.message}` };
    const { data, error: insertError } = await supabase
      .from("calendar_events")
      .insert({ ...eventFields({ ...v, recurrence_rule: null }, viewer), task_id: current.task_id, project_id: current.project_id, source: "manual" })
      .select("id, title, starts_at, all_day, recurrence_rule")
      .single();
    if (insertError) {
      // Put the occurrence back so nothing disappears.
      await supabase.from("calendar_events").update({ recurrence_exceptions: current.recurrence_exceptions }).eq("id", id);
      return { ok: false, message: `Couldn't change this occurrence: ${insertError.message}` };
    }
    const note = await applyReminder(supabase, viewer, data, v.remind);
    await logActivity(supabase, { action: "event.updated", entity_type: "event", entity_id: data.id, summary: `${data.title} (one occurrence)` });
    revalidate();
    return { ok: true, message: `Changed this occurrence of “${data.title}”.${note}` };
  }

  // This and following: end the old series the day before, start a new one.
  const ended = formatRule({ ...rule, until: addDays(occurrence, -1) });
  const { error } = await supabase.from("calendar_events").update({ recurrence_rule: ended }).eq("id", id);
  if (error) return { ok: false, message: `Couldn't split the series: ${error.message}` };
  const { data, error: insertError } = await supabase
    .from("calendar_events")
    .insert({ ...eventFields(v, viewer), task_id: current.task_id, project_id: current.project_id, source: "manual" })
    .select("id, title")
    .single();
  if (insertError) {
    await supabase.from("calendar_events").update({ recurrence_rule: current.recurrence_rule }).eq("id", id);
    return { ok: false, message: `Couldn't split the series: ${insertError.message}` };
  }
  await logActivity(supabase, { action: "event.updated", entity_type: "event", entity_id: data.id, summary: `${data.title} (from ${occurrence})` });
  revalidate();
  return { ok: true, message: `Changed “${data.title}” from this occurrence on.` };
}

// -----------------------------------------------------------------------------
// Delete with undo
// -----------------------------------------------------------------------------

const eventRow = z.object({
  id: z.uuid(),
  task_id: z.uuid().nullable(),
  project_id: z.uuid().nullable(),
  title: z.string().min(1).max(300),
  description: z.string().max(5000).nullable(),
  location: z.string().max(300).nullable(),
  category: z.enum(["class", "exam", "meeting", "focus", "personal", "deadline", "workout", "other"]),
  starts_at: z.string(),
  ends_at: z.string(),
  all_day: z.boolean(),
  recurrence_rule: z.string().max(200).nullable(),
  recurrence_exceptions: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).max(1000),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).nullable(),
  source: z.enum(["manual", "assistant", "automation", "google"]),
  created_at: z.string(),
});

export type EventUndo =
  | { kind: "restore"; event: z.infer<typeof eventRow> }
  | { kind: "revert"; id: string; recurrence_rule: string | null; recurrence_exceptions: string[] };

const undoSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("restore"), event: eventRow }),
  z.object({
    kind: z.literal("revert"),
    id: z.uuid(),
    recurrence_rule: z.string().max(200).nullable(),
    recurrence_exceptions: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).max(1000),
  }),
]);

export async function deleteEvent(input: { id: string; scope?: string; occurrenceDate?: string }): Promise<ActionState & { undo?: EventUndo }> {
  const viewer = await getViewer();
  const parsed = z
    .object({ id: z.uuid(), scope: scopeField, occurrenceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() })
    .safeParse(input);
  if (!parsed.success) return { ok: false, message: "That event id was not valid." };
  const { id, scope, occurrenceDate } = parsed.data;

  const supabase = await createClient();
  const { data: current, error: readError } = await supabase.from("calendar_events").select(EVENT_COLUMNS).eq("id", id).maybeSingle();
  if (readError) return { ok: false, message: `Couldn't delete the event: ${readError.message}` };
  if (!current) return { ok: false, message: "That event no longer exists." };

  const rule = parseRule(current.recurrence_rule);
  const anchor = localDate(Date.parse(current.starts_at), viewer.timeZone);
  const occurrence = occurrenceDate ?? anchor;
  const revert: EventUndo = { kind: "revert", id, recurrence_rule: current.recurrence_rule, recurrence_exceptions: current.recurrence_exceptions };

  if (rule && scope === "this") {
    const exceptions = [...new Set([...current.recurrence_exceptions, occurrence])].sort();
    const { error } = await supabase.from("calendar_events").update({ recurrence_exceptions: exceptions }).eq("id", id);
    if (error) return { ok: false, message: `Couldn't remove the occurrence: ${error.message}` };
    await logActivity(supabase, { action: "event.occurrence_removed", entity_type: "event", entity_id: id, summary: current.title, metadata: { date: occurrence } });
    revalidate();
    return { ok: true, message: `Removed this occurrence of “${current.title}”.`, undo: revert };
  }

  if (rule && scope === "following" && occurrence > anchor) {
    const { error } = await supabase
      .from("calendar_events")
      .update({ recurrence_rule: formatRule({ ...rule, until: addDays(occurrence, -1) }) })
      .eq("id", id);
    if (error) return { ok: false, message: `Couldn't end the series: ${error.message}` };
    await logActivity(supabase, { action: "event.series_ended", entity_type: "event", entity_id: id, summary: current.title, metadata: { from: occurrence } });
    revalidate();
    return { ok: true, message: `Removed “${current.title}” from this occurrence on.`, undo: revert };
  }

  const { error } = await supabase.from("calendar_events").delete().eq("id", id);
  if (error) return { ok: false, message: `Couldn't delete the event: ${error.message}` };
  await logActivity(supabase, { action: "event.deleted", entity_type: "event", entity_id: id, summary: current.title });
  revalidate();
  const snapshot = eventRow.safeParse(current);
  return { ok: true, message: `Deleted “${current.title}”.`, undo: snapshot.success ? { kind: "restore", event: snapshot.data } : undefined };
}

export async function undoEventDelete(input: EventUndo): Promise<ActionState> {
  await getViewer();
  const parsed = undoSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "That event can't be restored." };
  const supabase = await createClient();

  if (parsed.data.kind === "revert") {
    const { id, recurrence_rule, recurrence_exceptions } = parsed.data;
    const { data, error } = await supabase
      .from("calendar_events")
      .update({ recurrence_rule, recurrence_exceptions })
      .eq("id", id)
      .select("id, title")
      .maybeSingle();
    if (error) return { ok: false, message: `Couldn't restore the event: ${error.message}` };
    if (!data) return { ok: false, message: "That event no longer exists." };
    await logActivity(supabase, { action: "event.restored", entity_type: "event", entity_id: id, summary: data.title });
    revalidate();
    return { ok: true, message: `Restored “${data.title}”.` };
  }

  const e = parsed.data.event;
  const { data: task } = e.task_id ? await supabase.from("tasks").select("id").eq("id", e.task_id).maybeSingle() : { data: null };
  const { data: project } = e.project_id ? await supabase.from("projects").select("id").eq("id", e.project_id).maybeSingle() : { data: null };
  const { error } = await supabase.from("calendar_events").insert({ ...e, task_id: task?.id ?? null, project_id: project?.id ?? null });
  if (error) return { ok: false, message: `Couldn't restore the event: ${error.message}` };
  await logActivity(supabase, { action: "event.restored", entity_type: "event", entity_id: e.id, summary: e.title });
  revalidate();
  return { ok: true, message: `Restored “${e.title}”.` };
}
