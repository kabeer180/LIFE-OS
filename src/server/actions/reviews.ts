"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getViewer } from "@/lib/auth/session";
import { todayInZone } from "@/lib/time/zone";
import { startOfWeek } from "@/lib/habits/stats";
import { fieldErrorsOf, type ActionState } from "@/lib/validation/schemas";
import { weeklyReviewSchema } from "@/lib/validation/planning";
import { getWeekStats } from "../queries/review";
import { logActivity } from "../activity";

/**
 * Saves the weekly review with a snapshot of that week's numbers, so the
 * review keeps showing what the week looked like when it was written.
 */
export async function saveWeeklyReview(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const viewer = await getViewer();
  const parsed = weeklyReviewSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsOf(parsed.error) };
  const v = parsed.data;
  const today = todayInZone(viewer.timeZone);
  if (startOfWeek(v.week_start, viewer.profile.week_starts_on) !== v.week_start) {
    return { ok: false, message: "That date isn't the start of a week." };
  }
  if (v.week_start > today) return { ok: false, message: "You can't review a week that hasn't started." };

  const supabase = await createClient();
  let stats;
  try {
    stats = await getWeekStats(supabase, v.week_start, viewer.timeZone);
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "Couldn't load the week's numbers." };
  }
  const { data, error } = await supabase
    .from("weekly_reviews")
    .upsert(
      {
        week_start: v.week_start,
        went_well: v.went_well,
        to_improve: v.to_improve,
        next_focus: v.next_focus,
        stats,
        completed_at: new Date().toISOString(),
      },
      { onConflict: "user_id,week_start" },
    )
    .select("id")
    .single();
  if (error) return { ok: false, message: `Couldn't save the review: ${error.message}` };

  await logActivity(supabase, {
    action: "review.saved",
    entity_type: "weekly_review",
    entity_id: data.id,
    summary: `Week of ${v.week_start}`,
  });
  revalidatePath("/", "layout");
  return { ok: true, message: "Review saved." };
}
