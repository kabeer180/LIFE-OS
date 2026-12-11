"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getViewer } from "@/lib/auth/session";
import { fieldErrorsOf, noteCreateSchema, type ActionState } from "@/lib/validation/schemas";
import { logActivity } from "../activity";

export async function createNote(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await getViewer();
  const parsed = noteCreateSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsOf(parsed.error) };

  const supabase = await createClient();
  const { data, error } = await supabase.from("notes").insert(parsed.data).select("id, title").single();
  if (error) return { ok: false, message: `Couldn't save the note: ${error.message}` };

  await logActivity(supabase, { action: "note.created", entity_type: "note", entity_id: data.id, summary: data.title });
  revalidatePath("/", "layout");
  return { ok: true, message: `Saved “${data.title}”.` };
}

export async function deleteNote(input: { id: string }): Promise<ActionState> {
  await getViewer();
  const parsed = z.object({ id: z.uuid() }).safeParse(input);
  if (!parsed.success) return { ok: false, message: "That note id was not valid." };

  const supabase = await createClient();
  const { data, error } = await supabase.from("notes").delete().eq("id", parsed.data.id).select("id, title").maybeSingle();
  if (error) return { ok: false, message: `Couldn't delete the note: ${error.message}` };
  if (!data) return { ok: false, message: "That note no longer exists." };

  await logActivity(supabase, { action: "note.deleted", entity_type: "note", entity_id: data.id, summary: data.title });
  revalidatePath("/", "layout");
  return { ok: true, message: `Deleted “${data.title}”.` };
}
