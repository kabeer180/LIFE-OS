"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getViewer } from "@/lib/auth/session";
import type { ActionState } from "@/lib/validation/schemas";
import { logActivity } from "../activity";

const startInput = z.object({
  taskId: z.uuid().nullable().optional(),
  category: z.enum(["deep_work", "study", "coding", "reading", "exercise", "admin", "meeting", "other"]).default("deep_work"),
});

/** Starts a focus timer (a running time entry), optionally on a task. */
export async function startFocus(input: { taskId?: string | null; category?: string }): Promise<ActionState> {
  await getViewer();
  const parsed = startInput.safeParse(input);
  if (!parsed.success) return { ok: false, message: "That focus session was not valid." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("time_entries")
    .insert({
      task_id: parsed.data.taskId ?? null,
      category: parsed.data.category,
      started_at: new Date().toISOString(),
      source: "timer",
    })
    .select("id")
    .single();

  if (error) {
    if (error.code === "23505") return { ok: false, message: "A focus session is already running. Stop it first." };
    return { ok: false, message: `Couldn't start the session: ${error.message}` };
  }

  if (parsed.data.taskId) {
    await supabase.from("tasks").update({ status: "in_progress" }).eq("id", parsed.data.taskId).eq("status", "todo");
  }

  await logActivity(supabase, { action: "focus.started", entity_type: "time_entry", entity_id: data.id });
  revalidatePath("/", "layout");
  return { ok: true, message: "Focus session started." };
}

/** Stops the running focus timer. */
export async function stopFocus(input: { id: string }): Promise<ActionState> {
  await getViewer();
  const parsed = z.object({ id: z.uuid() }).safeParse(input);
  if (!parsed.success) return { ok: false, message: "That session id was not valid." };

  const supabase = await createClient();
  const { data: running } = await supabase
    .from("time_entries")
    .select("id, started_at")
    .eq("id", parsed.data.id)
    .is("ended_at", null)
    .maybeSingle();
  if (!running) return { ok: false, message: "That session has already stopped." };

  // ended_at must be after started_at; guard against clock skew on very short sessions.
  const endedAt = new Date(Math.max(Date.now(), new Date(running.started_at).getTime() + 1000));
  const { data, error } = await supabase
    .from("time_entries")
    .update({ ended_at: endedAt.toISOString() })
    .eq("id", running.id)
    .select("id, duration_minutes")
    .single();
  if (error) return { ok: false, message: `Couldn't stop the session: ${error.message}` };

  await logActivity(supabase, {
    action: "focus.stopped",
    entity_type: "time_entry",
    entity_id: data.id,
    metadata: { minutes: data.duration_minutes ?? 0 },
  });
  revalidatePath("/", "layout");
  const mins = data.duration_minutes ?? 0;
  return { ok: true, message: mins < 1 ? "Session stopped (under a minute)." : `Logged ${mins} min of focus.` };
}
