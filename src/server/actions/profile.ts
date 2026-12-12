"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getViewer } from "@/lib/auth/session";
import { fieldErrorsOf, profileSchema, type ActionState } from "@/lib/validation/schemas";
import { logActivity } from "../activity";

export async function saveProfile(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const viewer = await getViewer();
  const parsed = profileSchema.safeParse({
    display_name: formData.get("display_name"),
    timezone: formData.get("timezone"),
    currency: formData.get("currency"),
    day_starts_at: formData.get("day_starts_at"),
    day_ends_at: formData.get("day_ends_at"),
    week_starts_on: formData.get("week_starts_on") ?? undefined,
  });
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsOf(parsed.error) };

  const isOnboarding = formData.get("intent") === "onboarding";
  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({
      ...parsed.data,
      ...(viewer.profile.onboarded_at ? {} : { onboarded_at: new Date().toISOString() }),
    })
    .eq("id", viewer.id);

  if (error) return { ok: false, message: `Couldn't save your profile: ${error.message}` };

  await logActivity(supabase, {
    action: isOnboarding ? "profile.onboarded" : "profile.updated",
    entity_type: "profile",
    entity_id: viewer.id,
    summary: isOnboarding ? "Completed onboarding" : "Updated profile settings",
  });

  revalidatePath("/", "layout");
  if (isOnboarding) redirect("/home");
  return { ok: true, message: "Profile saved." };
}

const preferencesInput = z.object({ nudge_plan: z.boolean(), nudge_shutdown: z.boolean() });

/** Turns the daily "Plan your day" and "Time to shut down" nudges on or off. */
export async function saveNotificationPreferences(input: z.input<typeof preferencesInput>): Promise<ActionState> {
  const viewer = await getViewer();
  const parsed = preferencesInput.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Those settings were not valid." };
  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update(parsed.data).eq("id", viewer.id);
  if (error) return { ok: false, message: `Couldn't save your settings: ${error.message}` };
  await logActivity(supabase, { action: "profile.updated", entity_type: "profile", entity_id: viewer.id, summary: "Updated notification settings" });
  revalidatePath("/", "layout");
  return { ok: true, message: "Notification settings saved." };
}
