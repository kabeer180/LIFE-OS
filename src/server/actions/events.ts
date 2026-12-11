"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getViewer } from "@/lib/auth/session";
import { eventCreateSchema, fieldErrorsOf, type ActionState } from "@/lib/validation/schemas";
import { addDays, zonedTimeToUtc } from "@/lib/time/zone";
import { logActivity } from "../activity";

export async function createEvent(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const viewer = await getViewer();
  const parsed = eventCreateSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsOf(parsed.error) };

  const v = parsed.data;
  const tz = viewer.timeZone;
  const starts = v.all_day ? zonedTimeToUtc(v.date, "00:00", tz) : zonedTimeToUtc(v.date, v.start_time!, tz);
  const ends = v.all_day ? zonedTimeToUtc(addDays(v.date, 1), "00:00", tz) : zonedTimeToUtc(v.date, v.end_time!, tz);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("calendar_events")
    .insert({
      title: v.title,
      category: v.category,
      location: v.location ?? null,
      all_day: v.all_day,
      starts_at: starts.toISOString(),
      ends_at: ends.toISOString(),
      source: "manual",
    })
    .select("id, title")
    .single();

  if (error) return { ok: false, message: `Couldn't add the event: ${error.message}` };

  await logActivity(supabase, { action: "event.created", entity_type: "event", entity_id: data.id, summary: data.title });
  revalidatePath("/", "layout");
  return { ok: true, message: `Added “${data.title}” to your calendar.` };
}

export async function deleteEvent(input: { id: string }): Promise<ActionState> {
  await getViewer();
  const parsed = z.object({ id: z.uuid() }).safeParse(input);
  if (!parsed.success) return { ok: false, message: "That event id was not valid." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("calendar_events")
    .delete()
    .eq("id", parsed.data.id)
    .select("id, title")
    .maybeSingle();
  if (error) return { ok: false, message: `Couldn't delete the event: ${error.message}` };
  if (!data) return { ok: false, message: "That event no longer exists." };

  await logActivity(supabase, { action: "event.deleted", entity_type: "event", entity_id: data.id, summary: data.title });
  revalidatePath("/", "layout");
  return { ok: true, message: `Deleted “${data.title}”.` };
}
