import "server-only";
import type { SupabaseServerClient } from "@/lib/supabase/server";
import type { TaskRowData } from "@/components/tasks/task-row";

/** Adds each task's subtask statuses (one extra query for the whole list). */
export async function withSubtasks<T extends { id: string }>(supabase: SupabaseServerClient, rows: T[]): Promise<(T & { subtasks: { status: string }[] })[]> {
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);
  const byParent = new Map<string, { status: string }[]>();
  // Chunk to keep the request URL short.
  for (let i = 0; i < ids.length; i += 150) {
    const { data, error } = await supabase.from("tasks").select("parent_task_id, status").in("parent_task_id", ids.slice(i, i + 150));
    if (error) throw new Error(`Couldn't load subtasks: ${error.message}`);
    for (const s of data) {
      if (!s.parent_task_id) continue;
      const list = byParent.get(s.parent_task_id) ?? [];
      list.push({ status: s.status });
      byParent.set(s.parent_task_id, list);
    }
  }
  return rows.map((r) => ({ ...r, subtasks: byParent.get(r.id) ?? [] }));
}

export type { TaskRowData };
