/**
 * Focus engine: answers "What should I focus on now?" from real data only.
 *
 * It is deterministic and explainable: every point a task earns comes with a
 * reason the UI shows. Phase 3 layers the assistant on top of this (it can
 * explain, adjust and plan), but this engine stays the baseline so the
 * recommendation works without any AI provider configured.
 */

import { daysBetween } from "@/lib/time/zone";

export type FocusTask = {
  id: string;
  title: string;
  status: "todo" | "in_progress" | "done" | "cancelled" | string;
  priority: number; // 1 low · 2 medium · 3 high · 4 urgent
  due_date: string | null;
  due_time: string | null;
  scheduled_date: string | null;
  estimate_minutes: number | null;
  goal_id: string | null;
  project_name?: string | null;
};

export type FocusContext = {
  /** Today in the user's time zone, 'YYYY-MM-DD'. */
  today: string;
  /** Minutes since local midnight, in the user's time zone. */
  nowMinutes: number;
  /** Minutes until the next calendar event starts today, or until the day ends. */
  availableMinutes: number;
  /** Title of the next event, used in explanations. */
  nextEventTitle?: string | null;
  /** IDs of goals that are currently active. */
  activeGoalIds: ReadonlySet<string>;
  /** Tasks the user chose as today's top tasks in their daily plan. */
  plannedTaskIds?: ReadonlySet<string>;
};

export type FocusReason = { label: string; points: number };

export type FocusCandidate = {
  task: FocusTask;
  score: number;
  reasons: FocusReason[];
};

export type FocusRecommendation = {
  pick: FocusCandidate | null;
  alternatives: FocusCandidate[];
  availableMinutes: number;
  considered: number;
};

const PRIORITY_POINTS: Record<number, [number, string]> = {
  4: [40, "Marked urgent"],
  3: [28, "High priority"],
  2: [14, "Medium priority"],
  1: [5, "Low priority"],
};

function timeToMinutes(time: string) {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

export function scoreTask(task: FocusTask, ctx: FocusContext): FocusCandidate {
  const reasons: FocusReason[] = [];
  const add = (points: number, label: string) => reasons.push({ points, label });

  const [pPoints, pLabel] = PRIORITY_POINTS[task.priority] ?? PRIORITY_POINTS[2];
  add(pPoints, pLabel);

  if (task.due_date) {
    const days = daysBetween(ctx.today, task.due_date);
    if (days < 0) {
      const overdue = -days;
      add(35 + Math.min(overdue * 3, 15), overdue === 1 ? "Overdue since yesterday" : `Overdue by ${overdue} days`);
    } else if (days === 0) {
      if (task.due_time) {
        const minutesLeft = timeToMinutes(task.due_time) - ctx.nowMinutes;
        if (minutesLeft < 0) add(45, `Was due at ${task.due_time.slice(0, 5)} today`);
        else if (minutesLeft <= 180) add(42, `Due in ${formatDuration(minutesLeft)}`);
        else add(32, `Due today at ${task.due_time.slice(0, 5)}`);
      } else {
        add(30, "Due today");
      }
    } else if (days === 1) {
      add(18, "Due tomorrow");
    } else if (days <= 3) {
      add(10, `Due in ${days} days`);
    } else if (days <= 7) {
      add(5, "Due this week");
    }
  }

  if (task.scheduled_date && daysBetween(task.scheduled_date, ctx.today) >= 0) {
    add(12, task.scheduled_date === ctx.today ? "Planned for today" : "Planned earlier and still open");
  }

  if (ctx.plannedTaskIds?.has(task.id)) add(20, "One of your top tasks for today");

  if (task.status === "in_progress") add(8, "Already in progress");

  if (task.goal_id && ctx.activeGoalIds.has(task.goal_id)) add(6, "Moves an active goal forward");

  if (task.estimate_minutes) {
    if (task.estimate_minutes <= ctx.availableMinutes) {
      add(6, `Fits the ${formatDuration(ctx.availableMinutes)} you have free`);
    } else if (ctx.availableMinutes < 45) {
      add(-12, `Needs ${formatDuration(task.estimate_minutes)}, more than the time before your next commitment`);
    }
  }

  const score = reasons.reduce((sum, r) => sum + r.points, 0);
  return { task, score, reasons };
}

export function recommendFocus(tasks: FocusTask[], ctx: FocusContext): FocusRecommendation {
  const open = tasks.filter((t) => t.status === "todo" || t.status === "in_progress");
  const ranked = open
    .map((t) => scoreTask(t, ctx))
    .sort(
      (a, b) =>
        b.score - a.score ||
        // Tie-breakers: earlier deadline, then higher priority, then title for stability.
        (a.task.due_date ?? "9999-12-31").localeCompare(b.task.due_date ?? "9999-12-31") ||
        b.task.priority - a.task.priority ||
        a.task.title.localeCompare(b.task.title),
    );

  return {
    pick: ranked[0] ?? null,
    alternatives: ranked.slice(1, 3),
    availableMinutes: ctx.availableMinutes,
    considered: open.length,
  };
}

export function formatDuration(minutes: number) {
  const m = Math.max(0, Math.round(minutes));
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return rest ? `${h} h ${rest} min` : `${h} h`;
}
