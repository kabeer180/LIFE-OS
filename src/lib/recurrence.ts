/**
 * Recurrence for tasks and events: a small, strict subset of RFC 5545 RRULE.
 *
 *   FREQ=DAILY|WEEKLY|MONTHLY|YEARLY   required
 *   INTERVAL=n                          1–365, default 1
 *   BYDAY=MO,WE,FR                      weekly only
 *   UNTIL=YYYYMMDD                      last possible date, inclusive
 *   X-FROM=COMPLETION                   tasks only: count from the day it was completed
 *
 * All dates are plain 'YYYY-MM-DD' strings in the user's time zone. The first
 * occurrence (the anchor) is always part of the series.
 */

import { addDays, daysBetween, weekdayOf } from "@/lib/time/zone";

export type Freq = "DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY";

export type Recurrence = {
  freq: Freq;
  interval: number;
  /** Weekly only: 0 = Sunday ... 6 = Saturday, sorted Monday-first. */
  byDay: number[];
  fromCompletion: boolean;
  until: string | null;
};

const DAY_CODES = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"] as const;
const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const DAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const FREQS: Freq[] = ["DAILY", "WEEKLY", "MONTHLY", "YEARLY"];
export const MAX_INTERVAL = 365;

/** Monday-first ordering, so Mon–Sun reads naturally. */
const mondayFirst = (d: number) => (d + 6) % 7;
const sortDays = (days: number[]) => [...new Set(days)].sort((a, b) => mondayFirst(a) - mondayFirst(b));

export function parseRule(rule: string | null | undefined): Recurrence | null {
  if (!rule) return null;
  const parts = rule.trim().toUpperCase().split(";").filter(Boolean);
  const map = new Map<string, string>();
  for (const part of parts) {
    const [key, value, ...rest] = part.split("=");
    if (!key || value === undefined || rest.length || map.has(key)) return null;
    map.set(key, value);
  }
  for (const key of map.keys()) {
    if (!["FREQ", "INTERVAL", "BYDAY", "UNTIL", "X-FROM"].includes(key)) return null;
  }

  const freq = map.get("FREQ") as Freq | undefined;
  if (!freq || !FREQS.includes(freq)) return null;

  let interval = 1;
  if (map.has("INTERVAL")) {
    const raw = map.get("INTERVAL")!;
    if (!/^\d{1,3}$/.test(raw)) return null;
    interval = Number(raw);
    if (interval < 1 || interval > MAX_INTERVAL) return null;
  }

  let byDay: number[] = [];
  if (map.has("BYDAY")) {
    if (freq !== "WEEKLY") return null;
    const codes = map.get("BYDAY")!.split(",");
    const days = codes.map((c) => DAY_CODES.indexOf(c as (typeof DAY_CODES)[number]));
    if (days.some((d) => d < 0) || days.length === 0) return null;
    byDay = sortDays(days);
  }

  let until: string | null = null;
  if (map.has("UNTIL")) {
    const m = /^(\d{4})(\d{2})(\d{2})$/.exec(map.get("UNTIL")!);
    if (!m) return null;
    until = `${m[1]}-${m[2]}-${m[3]}`;
    if (!isRealDate(until)) return null;
  }

  let fromCompletion = false;
  if (map.has("X-FROM")) {
    if (map.get("X-FROM") !== "COMPLETION") return null;
    fromCompletion = true;
  }

  return { freq, interval, byDay, fromCompletion, until };
}

export function formatRule(r: Recurrence): string {
  const parts = [`FREQ=${r.freq}`];
  if (r.interval !== 1) parts.push(`INTERVAL=${r.interval}`);
  if (r.freq === "WEEKLY" && r.byDay.length) parts.push(`BYDAY=${sortDays(r.byDay).map((d) => DAY_CODES[d]).join(",")}`);
  if (r.until) parts.push(`UNTIL=${r.until.replaceAll("-", "")}`);
  if (r.fromCompletion) parts.push("X-FROM=COMPLETION");
  return parts.join(";");
}

/** Normalises a rule string, or returns null when it is not a supported rule. */
export function normalizeRule(rule: string | null | undefined): string | null {
  const parsed = parseRule(rule);
  return parsed ? formatRule(parsed) : null;
}

const UNIT: Record<Freq, [string, string]> = {
  DAILY: ["day", "days"],
  WEEKLY: ["week", "weeks"],
  MONTHLY: ["month", "months"],
  YEARLY: ["year", "years"],
};

function listDays(days: number[]) {
  const names = sortDays(days).map((d) => DAY_SHORT[d]);
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

function isWeekdays(days: number[]) {
  return days.length === 5 && [1, 2, 3, 4, 5].every((d) => days.includes(d));
}

/** Plain-language description, e.g. "Every Mon, Wed and Fri" or "Every 2 weeks". */
export function describeRule(r: Recurrence, anchor?: string | null): string {
  const [one, many] = UNIT[r.freq];
  let text: string;
  if (r.fromCompletion) {
    text = `${r.interval} ${r.interval === 1 ? one : many} after each completion`;
  } else if (r.freq === "WEEKLY" && r.byDay.length) {
    const days = isWeekdays(r.byDay) ? "weekday" : r.byDay.length === 2 && r.byDay.includes(0) && r.byDay.includes(6) ? "weekend day" : listDays(r.byDay);
    text = r.interval === 1 ? `Every ${days}` : `Every ${r.interval} weeks on ${days === "weekday" ? "weekdays" : days}`;
  } else if (r.interval === 1) {
    text = r.freq === "DAILY" ? "Every day" : r.freq === "WEEKLY" && anchor ? `Every ${DAY_NAMES[weekdayOf(anchor)]}` : `Every ${one}`;
    if (r.freq === "MONTHLY" && anchor) text = `Every month on day ${Number(anchor.slice(8))}`;
  } else {
    text = `Every ${r.interval} ${many}`;
  }
  if (r.until) text += ` until ${formatPlainDate(r.until)}`;
  return text;
}

export function describeRuleString(rule: string | null | undefined, anchor?: string | null) {
  const parsed = parseRule(rule);
  return parsed ? describeRule(parsed, anchor) : null;
}

function formatPlainDate(date: string) {
  const [y, m, d] = date.split("-").map(Number);
  return new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" }).format(
    new Date(Date.UTC(y, m - 1, d)),
  );
}

function isRealDate(date: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}

function daysInMonth(year: number, month: number) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** Adds months to a date, keeping `day` (clamped to the month's length). */
function monthsFrom(anchor: string, months: number) {
  const [y, m, d] = anchor.split("-").map(Number);
  const total = y * 12 + (m - 1) + months;
  const year = Math.floor(total / 12);
  const month = (total % 12) + 1;
  const day = Math.min(d, daysInMonth(year, month));
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** Safety cap: no loop in this module runs more than this many steps. */
const MAX_STEPS = 20000;

/**
 * Yields the series in ascending order, starting with the anchor, and stops at
 * `until` or after `stopAfter` (inclusive) or after MAX_STEPS.
 */
function* series(r: Recurrence, anchor: string, stopAfter: string): Generator<string> {
  const last = r.until && r.until < stopAfter ? r.until : stopAfter;
  if (anchor > last) return;
  yield anchor;
  let steps = 0;

  if (r.freq === "DAILY") {
    for (let d = addDays(anchor, r.interval); d <= last && steps < MAX_STEPS; d = addDays(d, r.interval), steps++) yield d;
    return;
  }

  if (r.freq === "WEEKLY") {
    const days = r.byDay.length ? r.byDay : [weekdayOf(anchor)];
    const monday = addDays(anchor, -mondayFirst(weekdayOf(anchor)));
    for (let w = 0; steps < MAX_STEPS; w += r.interval, steps++) {
      const weekStart = addDays(monday, w * 7);
      if (weekStart > last) return;
      for (const day of sortDays(days)) {
        const d = addDays(weekStart, mondayFirst(day));
        if (d > anchor && d <= last) yield d;
      }
    }
    return;
  }

  const months = r.freq === "MONTHLY" ? r.interval : r.interval * 12;
  for (let k = 1; steps < MAX_STEPS; k++, steps++) {
    const d = monthsFrom(anchor, k * months);
    if (d > last) return;
    yield d;
  }
}

/**
 * The next occurrence after a task is completed.
 *
 * Fixed schedules continue the series from the anchor, skipping dates that are
 * not after both the anchor and the completion day (so an overdue daily task
 * done today comes back tomorrow, not yesterday). Rules counted from
 * completion start from the completion day. Returns null when the series ends.
 */
export function nextOccurrence(r: Recurrence, anchor: string, completedOn: string): string | null {
  if (r.fromCompletion) {
    const base = completedOn;
    const next =
      r.freq === "DAILY"
        ? addDays(base, r.interval)
        : r.freq === "WEEKLY"
          ? addDays(base, 7 * r.interval)
          : monthsFrom(base, r.freq === "MONTHLY" ? r.interval : 12 * r.interval);
    return r.until && next > r.until ? null : next;
  }
  const after = completedOn > anchor ? completedOn : anchor;
  // The next date is always within one full period (plus a week or month of slack) of `after`.
  const limit =
    r.freq === "DAILY"
      ? addDays(after, r.interval)
      : r.freq === "WEEKLY"
        ? addDays(after, 7 * r.interval + 7)
        : monthsFrom(after, (r.freq === "MONTHLY" ? r.interval : 12 * r.interval) + 1);
  return occurrencesBetween(r, anchor, addDays(after, 1), limit)[0] ?? null;
}

/** Occurrence dates within [from, to], excluding removed dates. */
export function occurrencesBetween(
  r: Recurrence,
  anchor: string,
  from: string,
  to: string,
  exceptions: readonly string[] = [],
): string[] {
  if (to < from || to < anchor) return [];
  const skip = new Set(exceptions);
  const out: string[] = [];
  let start = anchor;
  // Jump close to `from` for daily rules so long-running series stay cheap.
  if (r.freq === "DAILY" && from > anchor) {
    const k = Math.floor(daysBetween(anchor, from) / r.interval);
    start = addDays(anchor, k * r.interval);
    for (const d of series(r, start, to)) if (d >= from && !skip.has(d)) out.push(d);
    return out;
  }
  for (const d of series(r, start, to)) if (d >= from && !skip.has(d)) out.push(d);
  return out;
}

export const WEEKDAY_CODES = DAY_CODES;
export const WEEKDAY_SHORT = DAY_SHORT;
