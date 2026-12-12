/**
 * Habit streaks, completion rates and history, computed from habit logs.
 *
 * Rules that keep streaks fair:
 *  - Days a daily habit is not scheduled (for example weekends) neither count nor break a streak.
 *  - A planned skip (a rest day) keeps the streak without counting as done.
 *  - Today never breaks a streak: until the day is over it is still "pending".
 *  - Weekly habits count weeks in which the target was reached.
 */

import { addDays, daysBetween, weekdayOf } from "@/lib/time/zone";

export type HabitDef = {
  cadence: "daily" | "weekly" | string;
  target_count: number;
  /** 0 = Sunday ... 6 = Saturday. Empty means every day. Daily habits only. */
  weekdays: number[];
  /** Local date the habit was created; history before it is not judged. */
  created_on: string;
};

export type HabitLog = { log_date: string; count: number; kind: "done" | "skip" | string };

export type DayStatus = "done" | "partial" | "skipped" | "missed" | "pending" | "rest" | "before" | "future";

/** Caps loops: no habit history is examined beyond ten years. */
const MAX_DAYS = 3660;

export function indexLogs(logs: readonly HabitLog[]) {
  const map = new Map<string, HabitLog>();
  for (const l of logs) map.set(l.log_date, l);
  return map;
}

export function isScheduledOn(h: HabitDef, date: string) {
  if (h.cadence !== "daily") return true;
  return h.weekdays.length === 0 || h.weekdays.includes(weekdayOf(date));
}

export function startOfWeek(date: string, weekStartsOn: number) {
  return addDays(date, -((weekdayOf(date) - weekStartsOn + 7) % 7));
}

export function dayStatus(h: HabitDef, logs: Map<string, HabitLog>, date: string, today: string): DayStatus {
  if (date > today) return "future";
  if (date < h.created_on) return "before";
  const log = logs.get(date);
  if (log?.kind === "skip") return "skipped";
  if (h.cadence === "daily" && !isScheduledOn(h, date)) return log && log.count > 0 ? "done" : "rest";
  const count = log?.kind === "done" ? log.count : 0;
  if (h.cadence === "daily") {
    if (count >= h.target_count) return "done";
    if (date === today) return count > 0 ? "partial" : "pending";
    return count > 0 ? "partial" : "missed";
  }
  // Weekly habits: a single day is done when logged; weeks are judged separately.
  return count > 0 ? "done" : date === today ? "pending" : "rest";
}

export function weekTotal(logs: Map<string, HabitLog>, weekStart: string, until: string) {
  let total = 0;
  let skipped = false;
  for (let i = 0; i < 7; i++) {
    const d = addDays(weekStart, i);
    if (d > until) break;
    const log = logs.get(d);
    if (log?.kind === "done") total += log.count;
    if (log?.kind === "skip") skipped = true;
  }
  return { total, skipped };
}

export function currentStreak(h: HabitDef, logs: Map<string, HabitLog>, today: string, weekStartsOn = 1): number {
  if (h.cadence === "weekly") {
    let streak = 0;
    let week = startOfWeek(today, weekStartsOn);
    const thisWeek = weekTotal(logs, week, today);
    if (thisWeek.total >= h.target_count) streak++;
    for (let i = 0; i < MAX_DAYS / 7; i++) {
      week = addDays(week, -7);
      if (addDays(week, 6) < h.created_on) break;
      const w = weekTotal(logs, week, today);
      if (w.total >= h.target_count) streak++;
      else if (w.skipped) continue;
      else break;
    }
    return streak;
  }

  let streak = 0;
  for (let i = 0; i < MAX_DAYS; i++) {
    const date = addDays(today, -i);
    if (date < h.created_on) break;
    const status = dayStatus(h, logs, date, today);
    if (status === "done") streak++;
    else if (status === "missed" || status === "partial") {
      if (date === today) continue;
      break;
    } else if (status === "pending") continue;
    // rest days and skipped days neither count nor break.
  }
  return streak;
}

export function bestStreak(h: HabitDef, logs: Map<string, HabitLog>, today: string, weekStartsOn = 1): number {
  const span = Math.min(daysBetween(h.created_on, today), MAX_DAYS);
  if (span < 0) return 0;
  let best = 0;
  let run = 0;

  if (h.cadence === "weekly") {
    const first = startOfWeek(addDays(today, -span), weekStartsOn);
    for (let week = first; week <= today; week = addDays(week, 7)) {
      const w = weekTotal(logs, week, today);
      if (w.total >= h.target_count) run++;
      else if (!w.skipped && addDays(week, 6) < today) run = 0;
      best = Math.max(best, run);
    }
    return best;
  }

  for (let i = span; i >= 0; i--) {
    const status = dayStatus(h, logs, addDays(today, -i), today);
    if (status === "done") run++;
    else if (status === "missed" || status === "partial") run = 0;
    best = Math.max(best, run);
  }
  return best;
}

/**
 * Share of scheduled days (or weeks) in the last `days` days that were done.
 * Skipped days and today (still pending) are left out. Null when nothing was due.
 */
export function completionRate(h: HabitDef, logs: Map<string, HabitLog>, today: string, days = 30, weekStartsOn = 1): number | null {
  if (h.cadence === "weekly") {
    let due = 0;
    let done = 0;
    const from = addDays(today, -(days - 1));
    for (let week = startOfWeek(from, weekStartsOn); week <= today; week = addDays(week, 7)) {
      const end = addDays(week, 6);
      if (end < h.created_on) continue;
      const w = weekTotal(logs, week, today);
      if (w.total >= h.target_count) {
        due++;
        done++;
      } else if (end < today && !w.skipped) due++;
    }
    return due ? done / due : null;
  }
  let due = 0;
  let done = 0;
  for (let i = 0; i < days; i++) {
    const status = dayStatus(h, logs, addDays(today, -i), today);
    if (status === "done") {
      due++;
      done++;
    } else if (status === "missed" || status === "partial") due++;
  }
  return due ? done / due : null;
}

export type HeatCell = { date: string; status: DayStatus; count: number };

/** Weeks × 7 grid ending with the current week, oldest week first. */
export function heatmap(h: HabitDef, logs: Map<string, HabitLog>, today: string, weeks = 26, weekStartsOn = 1): HeatCell[][] {
  const start = addDays(startOfWeek(today, weekStartsOn), -7 * (weeks - 1));
  const grid: HeatCell[][] = [];
  for (let w = 0; w < weeks; w++) {
    const col: HeatCell[] = [];
    for (let d = 0; d < 7; d++) {
      const date = addDays(start, w * 7 + d);
      const log = logs.get(date);
      col.push({ date, status: dayStatus(h, logs, date, today), count: log?.kind === "done" ? log.count : 0 });
    }
    grid.push(col);
  }
  return grid;
}
