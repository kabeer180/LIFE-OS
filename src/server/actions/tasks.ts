"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getViewer } from "@/lib/auth/session";
import { fieldErrorsOf, taskCreateSchema, type ActionState } from "@/lib/validation/schemas";
import { logActivity } from "../activity";

export async function createTask(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await getViewer();
  const parsed = taskCreateSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsOf(parsed.error) };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("tasks")
    .insert({ ...parsed.data, source: "manual" })
    .select("id, title")
    .single();

  if (error) return { ok: false, message: `Couldn't create the task: ${error.message}` };

  await logActivity(supabase, { action: "task.created", entity_type: "task", entity_id: data.id, summary: data.title });
  revalidatePath("/", "layout");
  return { ok: true, message: `Added “${data.title}”.` };
}

const statusInput = z.object({
  id: z.uuid(),
  status: z.enum(["todo", "in_progress", "done", "cancelled"]),
});

export async function setTaskStatus(input: { id: string; status: string }): Promise<ActionState> {
  await getViewer();
  const parsed = statusInput.safeParse(input);
  if (!parsed.success) return { ok: false, message: "That task update was not valid." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("tasks")
    .update({ status: parsed.data.status })
    .eq("id", parsed.data.id)
    .select("id, title, status")
    .maybeSingle();

  if (error) return { ok: false, message: `Couldn't update the task: ${error.message}` };
  if (!data) return { ok: false, message: "That task no longer exists." };

  await logActivity(supabase, {
    action: data.status === "done" ? "task.completed" : data.status === "todo" ? "task.reopened" : `task.${data.status}`,
    entity_type: "task",
    entity_id: data.id,
    summary: data.title,
  });
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function deleteTask(input: { id: string }): Promise<ActionState> {
  await getViewer();
  const parsed = z.object({ id: z.uuid() }).safeParse(input);
  if (!parsed.success) return { ok: false, message: "That task id was not valid." };

  const supabase = await createClient();
  const { data, error } = await supabase.from("tasks").delete().eq("id", parsed.data.id).select("id, title").maybeSingle();
  if (error) return { ok: false, message: `Couldn't delete the task: ${error.message}` };
  if (!data) return { ok: false, message: "That task no longer exists." };

  await logActivity(supabase, { action: "task.deleted", entity_type: "task", entity_id: data.id, summary: data.title });
  revalidatePath("/", "layout");
  return { ok: true, message: `Deleted “${data.title}”.` };
}
