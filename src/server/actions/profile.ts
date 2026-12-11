"use server";

import { redirect } from "next/navigation";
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
