/**
 * Time-blocking helpers for the daily plan. Times are minutes since local
 * midnight; the caller converts to and from real instants in the user's zone.
 */

export type Interval = { start: number; end: number };

export type BlockCandidate = { id: string; minutes: number | null };

export type PlacedBlock = { id: string; start: number; end: number; estimated: boolean };

export const DEFAULT_BLOCK_MINUTES = 30;
const DAY_MINUTES = 24 * 60;

function clamp(n: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, n));
}

/** Merges overlapping or touching intervals. */
export function mergeIntervals(intervals: readonly Interval[]): Interval[] {
  const sorted = intervals
    .map((i) => ({ start: clamp(i.start, 0, DAY_MINUTES), end: clamp(i.end, 0, DAY_MINUTES) }))
    .filter((i) => i.end > i.start)
    .sort((a, b) => a.start - b.start);
  const out: Interval[] = [];
  for (const i of sorted) {
    const last = out[out.length - 1];
    if (last && i.start <= last.end) last.end = Math.max(last.end, i.end);
    else out.push({ ...i });
  }
  return out;
}

/** Gaps of at least `minLength` minutes inside [windowStart, windowEnd] that no busy interval covers. */
export function freeSlots(windowStart: number, windowEnd: number, busy: readonly Interval[], minLength = 15): Interval[] {
  const start = clamp(windowStart, 0, DAY_MINUTES);
  const end = clamp(windowEnd, 0, DAY_MINUTES);
  if (end <= start) return [];
  const slots: Interval[] = [];
  let cursor = start;
  for (const b of mergeIntervals(busy)) {
    if (b.end <= cursor) continue;
    if (b.start >= end) break;
    if (b.start - cursor >= minLength) slots.push({ start: cursor, end: Math.min(b.start, end) });
    cursor = Math.max(cursor, b.end);
  }
  if (end - cursor >= minLength) slots.push({ start: cursor, end });
  return slots;
}

export function totalMinutes(intervals: readonly Interval[]) {
  return intervals.reduce((sum, i) => sum + (i.end - i.start), 0);
}

const roundUp = (n: number, step: number) => Math.ceil(n / step) * step;

/**
 * Places tasks, in the given order, into the first free slot with room for
 * them. Starts snap to `snap` minutes and a `gap` is left after each block.
 * Tasks without an estimate get DEFAULT_BLOCK_MINUTES. Tasks that do not fit
 * anywhere are returned in `unplaced`.
 */
export function autoSchedule(
  tasks: readonly BlockCandidate[],
  slots: readonly Interval[],
  options: { snap?: number; gap?: number } = {},
): { placed: PlacedBlock[]; unplaced: string[] } {
  const snap = options.snap ?? 5;
  const gap = options.gap ?? 5;
  const free = slots.map((s) => ({ ...s })).sort((a, b) => a.start - b.start);
  const placed: PlacedBlock[] = [];
  const unplaced: string[] = [];

  for (const t of tasks) {
    const minutes = t.minutes && t.minutes > 0 ? t.minutes : DEFAULT_BLOCK_MINUTES;
    let done = false;
    for (const slot of free) {
      const start = roundUp(slot.start, snap);
      if (start + minutes <= slot.end) {
        placed.push({ id: t.id, start, end: start + minutes, estimated: !t.minutes });
        slot.start = start + minutes + gap;
        done = true;
        break;
      }
    }
    if (!done) unplaced.push(t.id);
  }
  return { placed, unplaced };
}

/** How the plan compares with the time available. */
export function workload(estimates: readonly (number | null)[], free: readonly Interval[]) {
  const planned = estimates.reduce<number>((s, m) => s + (m && m > 0 ? m : DEFAULT_BLOCK_MINUTES), 0);
  const available = totalMinutes(free);
  return { planned, available, over: Math.max(0, planned - available), unestimated: estimates.filter((m) => !m).length };
}
