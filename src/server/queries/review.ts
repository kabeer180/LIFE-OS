import "server-only";
import type { SupabaseServerClient } from "@/lib/supabase/server";
import { addDays, dayBoundsUtc } from "@/lib/time/zone";

export type WeekStats = {
  tasks_completed: number;
  tasks_added: number;
  focus_minutes: number;
  habit_checkins: number;
  habit_skips: number;
  days_planned: number;
  days_shut_down: number;
  goal_checkins: number;
  milestones_completed: number;
  /** Completed tasks per project name; tasks without a project are counted under "No project". */
  by_project: { name: string; count: number }[];
};

/** Counts what happened in the week that starts on `weekStart` (a local date). All numbers come from the user's own records. */
export async function getWeekStats(supabase: SupabaseServerClient, weekStart: string, tz: string): Promise<WeekStats> {
  const weekEnd = addDays(weekStart, 7);
  const from = dayBoundsUtc(weekStart, tz).start.toISOString();
  const to = dayBoundsUtc(weekEnd, tz).start.toISOString();

  const [done, added, time, logs, plans, checkins, milestones] = await Promise.all([
    supabase.from("tasks").select("id, project:projects(name)").eq("status", "done").gte("completed_at", from).lt("completed_at", to).limit(2000),
    supabase.from("tasks").select("id", { count: "exact", head: true }).gte("created_at", from).lt("created_at", to),
    supabase.from("time_entries").select("duration_minutes").gte("started_at", from).lt("started_at", to).not("ended_at", "is", null).limit(2000),
    supabase.from("habit_logs").select("kind").gte("log_date", weekStart).lt("log_date", weekEnd).limit(2000),
    supabase.from("daily_plans").select("planned_at, shutdown_at").gte("plan_date", weekStart).lt("plan_date", weekEnd),
    supabase.from("goal_checkins").select("id", { count: "exact", head: true }).gte("created_at", from).lt("created_at", to),
    supabase.from("milestones").select("id", { count: "exact", head: true }).gte("completed_at", from).lt("completed_at", to),
  ]);
  for (const r of [done, added, time, logs, plans, checkins, milestones]) {
    if (r.error) throw new Error(`Couldn't load the week's numbers: ${r.error.message}`);
  }

  const projectCounts = new Map<string, number>();
  for (const t of done.data ?? []) {
    const name = (t.project as { name: string } | null)?.name ?? "No project";
    projectCounts.set(name, (projectCounts.get(name) ?? 0) + 1);
  }

  return {
    tasks_completed: done.data?.length ?? 0,
    tasks_added: added.count ?? 0,
    focus_minutes: (time.data ?? []).reduce((s, e) => s + (e.duration_minutes ?? 0), 0),
    habit_checkins: (logs.data ?? []).filter((l) => l.kind === "done").length,
    habit_skips: (logs.data ?? []).filter((l) => l.kind === "skip").length,
    days_planned: (plans.data ?? []).filter((p) => p.planned_at).length,
    days_shut_down: (plans.data ?? []).filter((p) => p.shutdown_at).length,
    goal_checkins: checkins.count ?? 0,
    milestones_completed: milestones.count ?? 0,
    by_project: Array.from(projectCounts, ([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8),
  };
}
