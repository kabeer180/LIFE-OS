import "server-only";
import type { SupabaseServerClient } from "@/lib/supabase/server";
import { pluralize } from "@/lib/utils";

export type ProjectProgress = {
  /** 0–1, or null when there is nothing to measure yet. */
  value: number | null;
  /** What the number is based on, in words. */
  basis: string;
  openTasks: number;
};

/**
 * Progress for each project: the share of milestones reached, or, for a
 * project without milestones, the share of its top-level tasks that are done.
 */
export async function projectProgress(supabase: SupabaseServerClient, ids: string[]): Promise<Map<string, ProjectProgress>> {
  const result = new Map<string, ProjectProgress>();
  if (!ids.length) return result;
  const milestones = new Map<string, { done: number; total: number }>();
  const tasks = new Map<string, { done: number; open: number }>();

  for (let i = 0; i < ids.length; i += 100) {
    const chunk = ids.slice(i, i + 100);
    const [m, t] = await Promise.all([
      supabase.from("milestones").select("project_id, completed_at").in("project_id", chunk),
      supabase.from("tasks").select("project_id, status").in("project_id", chunk).is("parent_task_id", null).neq("status", "cancelled"),
    ]);
    if (m.error) throw new Error(`Couldn't load milestones: ${m.error.message}`);
    if (t.error) throw new Error(`Couldn't load project tasks: ${t.error.message}`);
    for (const row of m.data) {
      if (!row.project_id) continue;
      const s = milestones.get(row.project_id) ?? { done: 0, total: 0 };
      s.total += 1;
      if (row.completed_at) s.done += 1;
      milestones.set(row.project_id, s);
    }
    for (const row of t.data) {
      if (!row.project_id) continue;
      const s = tasks.get(row.project_id) ?? { done: 0, open: 0 };
      if (row.status === "done") s.done += 1;
      else s.open += 1;
      tasks.set(row.project_id, s);
    }
  }

  for (const id of ids) {
    const m = milestones.get(id);
    const t = tasks.get(id) ?? { done: 0, open: 0 };
    if (m && m.total > 0) {
      result.set(id, { value: m.done / m.total, basis: `${m.done} of ${pluralize(m.total, "milestone")}`, openTasks: t.open });
    } else {
      const total = t.done + t.open;
      result.set(id, { value: total ? t.done / total : null, basis: total ? `${t.done} of ${pluralize(total, "task")} done` : "No tasks yet", openTasks: t.open });
    }
  }
  return result;
}
