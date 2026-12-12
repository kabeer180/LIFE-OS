/**
 * Turns stored events into the occurrences that fall in a time range.
 * Recurring events repeat on local dates in the user's time zone and keep their
 * local start time and duration, so a 09:00 class stays at 09:00 across DST.
 */

import { addDays, daysBetween, getZonedParts, toDateString, zonedTimeToUtc } from "@/lib/time/zone";
import { occurrencesBetween, parseRule } from "@/lib/recurrence";

export type StoredEvent = {
  id: string;
  title: string;
  category: string;
  location: string | null;
  description: string | null;
  starts_at: string;
  ends_at: string;
  all_day: boolean;
  recurrence_rule: string | null;
  recurrence_exceptions: string[];
  task_id: string | null;
};

export type Occurrence = StoredEvent & {
  /** Local date of this occurrence's start. */
  date: string;
  /** Instants of this occurrence, as epoch milliseconds. */
  start: number;
  end: number;
  recurring: boolean;
  /** Unique per occurrence (event id, plus the date for recurring events). */
  key: string;
};

export function localDate(ms: number, tz: string) {
  const p = getZonedParts(new Date(ms), tz);
  return toDateString(p.year, p.month, p.day);
}

function localTime(ms: number, tz: string) {
  const p = getZonedParts(new Date(ms), tz);
  return `${String(p.hour).padStart(2, "0")}:${String(p.minute).padStart(2, "0")}`;
}

/** Occurrences overlapping [rangeStart, rangeEnd), sorted by start. */
export function expandEvents(events: readonly StoredEvent[], rangeStart: Date, rangeEnd: Date, tz: string): Occurrence[] {
  const from = rangeStart.getTime();
  const to = rangeEnd.getTime();
  const out: Occurrence[] = [];

  for (const e of events) {
    const start = Date.parse(e.starts_at);
    const end = Date.parse(e.ends_at);
    const rule = parseRule(e.recurrence_rule);

    if (!rule) {
      if (start < to && end > from) {
        out.push({ ...e, date: localDate(start, tz), start, end, recurring: false, key: e.id });
      }
      continue;
    }

    const anchor = localDate(start, tz);
    const durationMs = Math.max(0, end - start);
    // All-day events span whole local days; timed events keep their duration.
    const spanDays = e.all_day ? Math.max(1, daysBetween(anchor, localDate(end - 1, tz)) + 1) : 0;
    const startTime = localTime(start, tz);
    // Look back far enough to catch occurrences that started earlier and are still running.
    const lookBackDays = e.all_day ? spanDays : Math.ceil(durationMs / 86_400_000) + 1;
    const firstDate = addDays(localDate(from, tz), -lookBackDays);
    const lastDate = localDate(to, tz);

    for (const date of occurrencesBetween(rule, anchor, firstDate, lastDate, e.recurrence_exceptions)) {
      const s = e.all_day ? zonedTimeToUtc(date, "00:00", tz).getTime() : zonedTimeToUtc(date, startTime, tz).getTime();
      const f = e.all_day ? zonedTimeToUtc(addDays(date, spanDays), "00:00", tz).getTime() : s + durationMs;
      if (s < to && f > from) {
        out.push({ ...e, date, start: s, end: f, recurring: true, key: `${e.id}:${date}` });
      }
    }
  }

  return out.sort((a, b) => a.start - b.start || Number(b.all_day) - Number(a.all_day) || a.title.localeCompare(b.title));
}

/** Pairs of timed occurrences that overlap; used to flag double-booking. */
export function findConflicts(occurrences: readonly Occurrence[]): Set<string> {
  const timed = occurrences.filter((o) => !o.all_day).sort((a, b) => a.start - b.start);
  const conflicts = new Set<string>();
  for (let i = 0; i < timed.length; i++) {
    for (let j = i + 1; j < timed.length && timed[j].start < timed[i].end; j++) {
      conflicts.add(timed[i].key);
      conflicts.add(timed[j].key);
    }
  }
  return conflicts;
}
