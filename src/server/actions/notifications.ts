"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getViewer } from "@/lib/auth/session";
import type { ActionState } from "@/lib/validation/schemas";

export async function markAllNotificationsRead(): Promise<ActionState> {
  await getViewer();
  const supabase = await createClient();
  const { error } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .is("read_at", null);
  if (error) return { ok: false, message: `Couldn't update notifications: ${error.message}` };
  revalidatePath("/", "layout");
  return { ok: true };
}
