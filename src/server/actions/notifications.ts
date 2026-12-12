"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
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

export async function markNotificationRead(input: { id: string }): Promise<ActionState> {
  await getViewer();
  const parsed = z.object({ id: z.uuid() }).safeParse(input);
  if (!parsed.success) return { ok: false, message: "That notification id was not valid." };
  const supabase = await createClient();
  const { error } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("id", parsed.data.id)
    .is("read_at", null);
  if (error) return { ok: false, message: `Couldn't update the notification: ${error.message}` };
  return { ok: true };
}

/** Deletes notifications that have been read, after the user confirms. Unread ones are kept. */
export async function clearReadNotifications(): Promise<ActionState> {
  await getViewer();
  const supabase = await createClient();
  const { error, count } = await supabase.from("notifications").delete({ count: "exact" }).not("read_at", "is", null);
  if (error) return { ok: false, message: `Couldn't clear notifications: ${error.message}` };
  revalidatePath("/", "layout");
  return { ok: true, message: count ? `Cleared ${count} read ${count === 1 ? "notification" : "notifications"}.` : "Nothing to clear." };
}
