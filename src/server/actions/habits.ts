"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getViewer } from "@/lib/auth/session";
import { todayInZone } from "@/lib/time/zone";
import type { ActionState } from "@/lib/validation/schemas";
import { logActivity } from "../activity";

/** Marks a habit done for today (or undoes it). Today is computed in the user's time zone. */
export async function toggleHabitToday(input: { habitId: string; done: boolean }): Promise<ActionState> {
  const viewer = await getViewer();
  const parsed = z.object({ habitId: z.uuid(), done: z.boolean() }).safeParse(input);
  if (!parsed.success) return { ok: false, message: "That habit update was not valid." };

  const today = todayInZone(viewer.timeZone);
  const supabase = await createClient();

  if (parsed.data.done) {
    const { data: habit } = await supabase
      .from("habits")
      .select("id, name, target_count")
      .eq("id", parsed.data.habitId)
      .maybeSingle();
    if (!habit) return { ok: false, message: "That habit no longer exists." };
    const { error } = await supabase
      .from("habit_logs")
      .upsert({ habit_id: habit.id, log_date: today, count: habit.target_count }, { onConflict: "habit_id,log_date" });
    if (error) return { ok: false, message: `Couldn't log the habit: ${error.message}` };
    await logActivity(supabase, { action: "habit.logged", entity_type: "habit", entity_id: habit.id, summary: habit.name });
  } else {
    const { error } = await supabase
      .from("habit_logs")
      .delete()
      .eq("habit_id", parsed.data.habitId)
      .eq("log_date", today);
    if (error) return { ok: false, message: `Couldn't undo the habit: ${error.message}` };
    await logActivity(supabase, { action: "habit.unlogged", entity_type: "habit", entity_id: parsed.data.habitId });
  }

  revalidatePath("/", "layout");
  return { ok: true };
}
