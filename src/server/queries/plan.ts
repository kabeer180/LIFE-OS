import "server-only";
import type { SupabaseServerClient } from "@/lib/supabase/server";
import type { Viewer } from "@/lib/auth/session";
import { addDays, dayBoundsUtc, minutesOfDayInZone, timeToMinutes } from "@/lib/time/zone";
import { freeSlots, workload, type Interval } from "@/lib/planning/schedule";
import { loadOccurrences } from "./calendar";

export type PlanTask = {
  id: string;
  title: string;
  status: string;
  priority: number;
  due_date: string | null;
  due_time: string | null;
  scheduled_date: string | null;
  estimate_minutes: number | null;
  project: { name: string } | null;
};

export type PlanBlock = { key: string; title: string; category: string; startMin: number; endMin: number; taskId: string | null; allDay: boolean };

export type PlanData = {
  date: string;
  plan: {
    top_task_ids: string[];
    intention: string | null;
    planned_at: string | null;
    shutdown_at: string | null;
    wins: string | null;
    reflection: string | null;
    energy: number | null;
    mood: number | null;
  } | null;
  candidates: PlanTask[];
  top: PlanTask[];
  blocks: PlanBlock[];
  free: Interval[];
  window: { start: number; end: number };
  load: ReturnType<typeof workload>;
  blockedTaskIds: string[];
};

const TASK_SELECT = "id, title, status, priority, due_date, due_time, scheduled_date, estimate_minutes, project:projects(name)";

/**
 * Everything the planner needs for one day: the saved plan, tasks worth
 * considering, the day's events, free time and how the plan fits in it.
 */
export async function getPlanData(supabase: SupabaseServerClient, viewer: Viewer, date: string, now: Date, today: string): Promise<PlanData> {
  const tz = viewer.timeZone;
  const horizon = addDays(date, 7);
  const { start: dayStart, end: dayEnd } = dayBoundsUtc(date, tz);

  const [planRes, openRes, occurrences] = await Promise.all([
    supabase
      .from("daily_plans")
      .select("top_task_ids, intention, planned_at, shutdown_at, wins, reflection, energy, mood")
      .eq("plan_date", date)
      .maybeSingle(),
    supabase
      .from("tasks")
      .select(TASK_SELECT)
      .in("status", ["todo", "in_progress"])
      .is("parent_task_id", null)
      .or(`due_date.lte.${horizon},scheduled_date.lte.${date},priority.gte.3,status.eq.in_progress`)
      .order("due_date", { ascending: true, nullsFirst: false })
      .order("priority", { ascending: false })
      .limit(200),
    loadOccurrences(supabase, dayStart, dayEnd, tz),
  ]);
  if (planRes.error) throw new Error(`Couldn't load your plan: ${planRes.error.message}`);
  if (openRes.error) throw new Error(`Couldn't load your tasks: ${openRes.error.message}`);

  const plan = planRes.data;
  const open = (openRes.data ?? []) as PlanTask[];
  const topIds = plan?.top_task_ids ?? [];
  // Top tasks that are no longer open (finished or deleted) still show if finished, so the plan reads true.
  let top = topIds.map((id) => open.find((t) => t.id === id)).filter((t): t is PlanTask => !!t);
  const missing = topIds.filter((id) => !top.some((t) => t.id === id));
  if (missing.length) {
    const { data } = await supabase.from("tasks").select(TASK_SELECT).in("id", missing);
    const found = (data ?? []) as PlanTask[];
    top = topIds.map((id) => top.find((t) => t.id === id) ?? found.find((t) => t.id === id)).filter((t): t is PlanTask => !!t);
  }

  const startMs = dayStart.getTime();
  const endMs = dayEnd.getTime();
  const blocks: PlanBlock[] = occurrences.map((o) => ({
    key: o.key,
    title: o.title,
    category: o.category,
    allDay: o.all_day,
    taskId: o.task_id,
    startMin: o.start <= startMs ? 0 : minutesOfDayInZone(new Date(o.start), tz),
    endMin: o.end >= endMs ? 24 * 60 : minutesOfDayInZone(new Date(o.end), tz),
  }));

  let windowStart = timeToMinutes(viewer.profile.day_starts_at);
  const windowEnd = timeToMinutes(viewer.profile.day_ends_at);
  if (date === today) windowStart = Math.max(windowStart, Math.min(windowEnd, minutesOfDayInZone(now, tz)));
  const busy = blocks.filter((b) => !b.allDay).map((b) => ({ start: b.startMin, end: b.endMin }));
  const free = date < today ? [] : freeSlots(windowStart, windowEnd, busy);
  const blockedTaskIds = Array.from(new Set(blocks.filter((b) => b.taskId).map((b) => b.taskId as string)));
  // Tasks that already have a block are counted in the calendar, not twice.
  const unblockedTop = top.filter((t) => t.status !== "done" && !blockedTaskIds.includes(t.id));

  return {
    date,
    plan,
    candidates: open,
    top,
    blocks,
    free,
    window: { start: windowStart, end: windowEnd },
    load: workload(
      unblockedTop.map((t) => t.estimate_minutes),
      free,
    ),
    blockedTaskIds,
  };
}
