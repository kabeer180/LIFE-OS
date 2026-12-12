"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getViewer } from "@/lib/auth/session";
import { fieldErrorsOf, type ActionState } from "@/lib/validation/schemas";
import { milestoneSchema, projectSchema } from "@/lib/validation/planning";
import { logActivity } from "../activity";

function revalidate() {
  revalidatePath("/", "layout");
}

function projectFields(v: z.infer<typeof projectSchema>) {
  return {
    ...v,
    completed_at: v.status === "completed" ? new Date().toISOString() : null,
  };
}

export async function createProject(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await getViewer();
  const parsed = projectSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsOf(parsed.error) };

  const supabase = await createClient();
  const { data: last } = await supabase.from("projects").select("position").order("position", { ascending: false }).limit(1).maybeSingle();
  const { data, error } = await supabase
    .from("projects")
    .insert({ ...projectFields(parsed.data), position: (last?.position ?? 0) + 1 })
    .select("id, name")
    .single();
  if (error) return { ok: false, message: `Couldn't create the project: ${error.message}` };

  await logActivity(supabase, { action: "project.created", entity_type: "project", entity_id: data.id, summary: data.name });
  revalidate();
  redirect(`/projects/${data.id}`);
}

export async function updateProject(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await getViewer();
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) return { ok: false, message: "That project could not be identified." };
  const parsed = projectSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsOf(parsed.error) };

  const supabase = await createClient();
  const { data: current } = await supabase.from("projects").select("status, completed_at").eq("id", id.data).maybeSingle();
  if (!current) return { ok: false, message: "That project no longer exists." };
  const fields = projectFields(parsed.data);
  if (parsed.data.status === "completed" && current.status === "completed") fields.completed_at = current.completed_at;

  const { data, error } = await supabase.from("projects").update(fields).eq("id", id.data).select("id, name, status").maybeSingle();
  if (error) return { ok: false, message: `Couldn't save the project: ${error.message}` };
  if (!data) return { ok: false, message: "That project no longer exists." };

  await logActivity(supabase, {
    action: data.status === "completed" && current.status !== "completed" ? "project.completed" : "project.updated",
    entity_type: "project",
    entity_id: data.id,
    summary: data.name,
  });
  revalidate();
  return { ok: true, message: `Saved “${data.name}”.` };
}

export async function setProjectStatus(input: { id: string; status: string }): Promise<ActionState> {
  await getViewer();
  const parsed = z.object({ id: z.uuid(), status: z.enum(["planning", "active", "paused", "completed", "archived"]) }).safeParse(input);
  if (!parsed.success) return { ok: false, message: "That project update was not valid." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("projects")
    .update({ status: parsed.data.status, completed_at: parsed.data.status === "completed" ? new Date().toISOString() : null })
    .eq("id", parsed.data.id)
    .select("id, name")
    .maybeSingle();
  if (error) return { ok: false, message: `Couldn't update the project: ${error.message}` };
  if (!data) return { ok: false, message: "That project no longer exists." };
  await logActivity(supabase, { action: `project.${parsed.data.status}`, entity_type: "project", entity_id: data.id, summary: data.name });
  revalidate();
  return { ok: true, message: parsed.data.status === "archived" ? `Archived “${data.name}”.` : `Updated “${data.name}”.` };
}

/**
 * Deletes a project after confirmation. Its tasks are kept and simply lose the
 * project link (the database sets project_id to null); milestones are removed.
 */
export async function deleteProject(input: { id: string }): Promise<ActionState> {
  await getViewer();
  const parsed = z.object({ id: z.uuid() }).safeParse(input);
  if (!parsed.success) return { ok: false, message: "That project id was not valid." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("projects").delete().eq("id", parsed.data.id).select("id, name").maybeSingle();
  if (error) return { ok: false, message: `Couldn't delete the project: ${error.message}` };
  if (!data) return { ok: false, message: "That project no longer exists." };
  await logActivity(supabase, { action: "project.deleted", entity_type: "project", entity_id: data.id, summary: data.name });
  revalidate();
  return { ok: true, message: `Deleted “${data.name}”. Its tasks were kept.` };
}

// -----------------------------------------------------------------------------
// Milestones (shared by projects and goals)
// -----------------------------------------------------------------------------

export async function createMilestone(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await getViewer();
  const parsed = milestoneSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    const errors = fieldErrorsOf(parsed.error);
    return { ok: false, fieldErrors: errors, message: parsed.error.issues.find((i) => i.path.length === 0)?.message };
  }
  const supabase = await createClient();
  const parentFilter = parsed.data.project_id ? { column: "project_id", value: parsed.data.project_id } : { column: "goal_id", value: parsed.data.goal_id! };
  const { data: last } = await supabase
    .from("milestones")
    .select("position")
    .eq(parentFilter.column as "project_id", parentFilter.value)
    .order("position", { ascending: false })
    .limit(1)
    .maybeSingle();
  const { data, error } = await supabase
    .from("milestones")
    .insert({ ...parsed.data, position: (last?.position ?? 0) + 1 })
    .select("id, title")
    .single();
  if (error) return { ok: false, message: `Couldn't add the milestone: ${/foreign key/i.test(error.message) ? "its goal or project no longer exists." : error.message}` };
  await logActivity(supabase, { action: "milestone.created", entity_type: "milestone", entity_id: data.id, summary: data.title });
  revalidate();
  return { ok: true, message: `Added milestone “${data.title}”.` };
}

export async function toggleMilestone(input: { id: string; done: boolean }): Promise<ActionState> {
  await getViewer();
  const parsed = z.object({ id: z.uuid(), done: z.boolean() }).safeParse(input);
  if (!parsed.success) return { ok: false, message: "That milestone update was not valid." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("milestones")
    .update({ completed_at: parsed.data.done ? new Date().toISOString() : null })
    .eq("id", parsed.data.id)
    .select("id, title")
    .maybeSingle();
  if (error) return { ok: false, message: `Couldn't update the milestone: ${error.message}` };
  if (!data) return { ok: false, message: "That milestone no longer exists." };
  await logActivity(supabase, {
    action: parsed.data.done ? "milestone.completed" : "milestone.reopened",
    entity_type: "milestone",
    entity_id: data.id,
    summary: data.title,
  });
  revalidate();
  return { ok: true };
}

export async function deleteMilestone(input: { id: string }): Promise<ActionState> {
  await getViewer();
  const parsed = z.object({ id: z.uuid() }).safeParse(input);
  if (!parsed.success) return { ok: false, message: "That milestone id was not valid." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("milestones").delete().eq("id", parsed.data.id).select("id, title").maybeSingle();
  if (error) return { ok: false, message: `Couldn't delete the milestone: ${error.message}` };
  if (!data) return { ok: false, message: "That milestone no longer exists." };
  await logActivity(supabase, { action: "milestone.deleted", entity_type: "milestone", entity_id: data.id, summary: data.title });
  revalidate();
  return { ok: true, message: `Deleted milestone “${data.title}”.` };
}
