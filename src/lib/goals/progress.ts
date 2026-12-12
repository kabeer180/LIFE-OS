/**
 * Goal and project progress. Every number comes from the user's own data:
 * milestones, linked tasks, a metric they log, or a percentage they set.
 */

import { daysBetween } from "@/lib/time/zone";

export type GoalProgressInput = {
  progress_mode: "milestones" | "metric" | "manual" | "tasks" | string;
  metric_start: number | null;
  metric_target: number | null;
  metric_current: number | null;
  manual_progress: number | null;
};

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));

/** 0–1, or null when there is nothing to measure yet. */
export function goalProgress(
  goal: GoalProgressInput,
  milestones: readonly { completed_at: string | null }[],
  tasks: readonly { status: string }[],
): number | null {
  switch (goal.progress_mode) {
    case "manual":
      return goal.manual_progress == null ? null : clamp01(goal.manual_progress / 100);
    case "metric": {
      if (goal.metric_target == null) return null;
      const start = goal.metric_start ?? 0;
      const current = goal.metric_current ?? start;
      const span = goal.metric_target - start;
      if (span === 0) return current === goal.metric_target ? 1 : 0;
      return clamp01((current - start) / span);
    }
    case "tasks": {
      const live = tasks.filter((t) => t.status !== "cancelled");
      return live.length ? live.filter((t) => t.status === "done").length / live.length : null;
    }
    default:
      return milestones.length ? milestones.filter((m) => m.completed_at).length / milestones.length : null;
  }
}

export const STALL_DAYS = 14;

/** Days since the goal last moved, when an active goal has not moved for STALL_DAYS or more. */
export function stalledDays(goal: { status: string; progress_updated_at: string }, now: Date): number | null {
  if (goal.status !== "active") return null;
  const days = Math.floor((now.getTime() - Date.parse(goal.progress_updated_at)) / 86_400_000);
  return days >= STALL_DAYS ? days : null;
}

export type ScheduleHealth = {
  /** Share of the planned duration that has passed, 0–1, or null without both dates. */
  expected: number | null;
  actual: number | null;
  status: "no_dates" | "on_track" | "behind" | "overdue" | "done";
  daysLeft: number | null;
};

/**
 * Compares progress with time elapsed between start and target dates. A
 * project counts as behind when it trails the elapsed share by 15 points or more.
 */
export function scheduleHealth(
  dates: { start_date: string | null; target_date: string | null; created_on: string },
  progress: number | null,
  today: string,
  complete = false,
): ScheduleHealth {
  if (complete) return { expected: null, actual: progress, status: "done", daysLeft: null };
  if (!dates.target_date) return { expected: null, actual: progress, status: "no_dates", daysLeft: null };
  const daysLeft = daysBetween(today, dates.target_date);
  if (daysLeft < 0) return { expected: 1, actual: progress, status: (progress ?? 0) >= 1 ? "done" : "overdue", daysLeft };
  const start = dates.start_date ?? dates.created_on;
  const total = daysBetween(start, dates.target_date);
  const expected = total <= 0 ? 1 : clamp01(daysBetween(start, today) / total);
  const behind = progress !== null && expected - progress >= 0.15;
  return { expected, actual: progress, status: behind ? "behind" : "on_track", daysLeft };
}
