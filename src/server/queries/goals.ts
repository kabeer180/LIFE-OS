import "server-only";
import type { SupabaseServerClient } from "@/lib/supabase/server";
import { goalProgress, type GoalProgressInput } from "@/lib/goals/progress";
import { pluralize } from "@/lib/utils";

export type GoalStats = { value: number | null; basis: string; openTasks: number; doneTasks: number };

function formatNumber(n: number) {
  return new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(n);
}

/** Progress for each goal, measured the way the goal says (milestones, tasks, a number or an estimate). */
export async function goalStats(
  supabase: SupabaseServerClient,
  goals: (GoalProgressInput & { id: string; metric_unit: string | null })[],
): Promise<Map<string, GoalStats>> {
  const result = new Map<string, GoalStats>();
  if (!goals.length) return result;
  const ids = goals.map((g) => g.id);
  const milestones = new Map<string, { completed_at: string | null }[]>();
  const tasks = new Map<string, { status: string }[]>();

  for (let i = 0; i < ids.length; i += 100) {
    const chunk = ids.slice(i, i + 100);
    const [m, t] = await Promise.all([
      supabase.from("milestones").select("goal_id, completed_at").in("goal_id", chunk),
      supabase.from("tasks").select("goal_id, status").in("goal_id", chunk).is("parent_task_id", null).neq("status", "cancelled"),
    ]);
    if (m.error) throw new Error(`Couldn't load milestones: ${m.error.message}`);
    if (t.error) throw new Error(`Couldn't load goal tasks: ${t.error.message}`);
    for (const row of m.data) if (row.goal_id) milestones.set(row.goal_id, [...(milestones.get(row.goal_id) ?? []), row]);
    for (const row of t.data) if (row.goal_id) tasks.set(row.goal_id, [...(tasks.get(row.goal_id) ?? []), row]);
  }

  for (const g of goals) {
    const ms = milestones.get(g.id) ?? [];
    const ts = tasks.get(g.id) ?? [];
    const done = ts.filter((t) => t.status === "done").length;
    const open = ts.length - done;
    const value = goalProgress(g, ms, ts);
    let basis: string;
    switch (g.progress_mode) {
      case "metric": {
        const unit = g.metric_unit ? ` ${g.metric_unit}` : "";
        basis =
          g.metric_target == null
            ? "No target set"
            : `${formatNumber(g.metric_current ?? g.metric_start ?? 0)} of ${formatNumber(g.metric_target)}${unit}`;
        break;
      }
      case "manual":
        basis = g.manual_progress == null ? "No estimate logged yet" : "Your own estimate";
        break;
      case "tasks":
        basis = ts.length ? `${done} of ${pluralize(ts.length, "task")} done` : "No linked tasks yet";
        break;
      default:
        basis = ms.length ? `${ms.filter((m) => m.completed_at).length} of ${pluralize(ms.length, "milestone")}` : "No milestones yet";
    }
    result.set(g.id, { value, basis, openTasks: open, doneTasks: done });
  }
  return result;
}
