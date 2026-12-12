import { describe, expect, it } from "vitest";
import { dayBoundsUtc, zonedTimeToUtc } from "@/lib/time/zone";
import { expandEvents, findConflicts, type StoredEvent } from "./expand";

const tz = "Asia/Kolkata";
const ev = (over: Partial<StoredEvent>): StoredEvent => ({
  id: "e1",
  title: "Lecture",
  category: "class",
  location: null,
  description: null,
  starts_at: zonedTimeToUtc("2026-12-14", "09:00", tz).toISOString(),
  ends_at: zonedTimeToUtc("2026-12-14", "10:30", tz).toISOString(),
  all_day: false,
  recurrence_rule: null,
  recurrence_exceptions: [],
  task_id: null,
  ...over,
});

const range = (from: string, to: string) => [dayBoundsUtc(from, tz).start, dayBoundsUtc(to, tz).end] as const;

describe("expandEvents", () => {
  it("returns one-off events that overlap the range", () => {
    const [s, e] = range("2026-12-14", "2026-12-14");
    expect(expandEvents([ev({})], s, e, tz)).toHaveLength(1);
    const [s2, e2] = range("2026-12-15", "2026-12-20");
    expect(expandEvents([ev({})], s2, e2, tz)).toHaveLength(0);
  });

  it("repeats on the rule's days at the same local time, skipping removed dates", () => {
    const [s, e] = range("2026-12-14", "2026-12-27");
    const occ = expandEvents([ev({ recurrence_rule: "FREQ=WEEKLY;BYDAY=MO,WE", recurrence_exceptions: ["2026-12-16"] })], s, e, tz);
    expect(occ.map((o) => o.date)).toEqual(["2026-12-14", "2026-12-21", "2026-12-23"]);
    expect(occ[1].start).toBe(zonedTimeToUtc("2026-12-21", "09:00", tz).getTime());
    expect(occ[1].end - occ[1].start).toBe(90 * 60_000);
    expect(new Set(occ.map((o) => o.key)).size).toBe(3);
  });

  it("does not produce occurrences before the first one", () => {
    const [s, e] = range("2026-12-01", "2026-12-13");
    expect(expandEvents([ev({ recurrence_rule: "FREQ=DAILY" })], s, e, tz)).toHaveLength(0);
  });

  it("keeps multi-day all-day events whole", () => {
    const allDay = ev({
      all_day: true,
      starts_at: zonedTimeToUtc("2026-12-14", "00:00", tz).toISOString(),
      ends_at: zonedTimeToUtc("2026-12-16", "00:00", tz).toISOString(),
      recurrence_rule: "FREQ=WEEKLY",
    });
    const [s, e] = range("2026-12-22", "2026-12-22");
    const occ = expandEvents([allDay], s, e, tz);
    expect(occ.map((o) => o.date)).toEqual(["2026-12-21"]);
    expect(occ[0].end - occ[0].start).toBe(2 * 86_400_000);
  });

  it("keeps local wall-clock time across a DST change", () => {
    const ny = "America/New_York";
    const e = ev({
      starts_at: zonedTimeToUtc("2026-10-26", "09:00", ny).toISOString(),
      ends_at: zonedTimeToUtc("2026-10-26", "10:00", ny).toISOString(),
      recurrence_rule: "FREQ=WEEKLY",
    });
    const occ = expandEvents([e], dayBoundsUtc("2026-11-02", ny).start, dayBoundsUtc("2026-11-02", ny).end, ny);
    expect(occ[0].start).toBe(zonedTimeToUtc("2026-11-02", "09:00", ny).getTime());
  });
});

describe("findConflicts", () => {
  it("flags overlapping timed events only", () => {
    const [s, e] = range("2026-12-14", "2026-12-14");
    const occ = expandEvents(
      [
        ev({ id: "a" }),
        ev({ id: "b", starts_at: zonedTimeToUtc("2026-12-14", "10:00", tz).toISOString(), ends_at: zonedTimeToUtc("2026-12-14", "11:00", tz).toISOString() }),
        ev({ id: "c", starts_at: zonedTimeToUtc("2026-12-14", "11:00", tz).toISOString(), ends_at: zonedTimeToUtc("2026-12-14", "12:00", tz).toISOString() }),
      ],
      s,
      e,
      tz,
    );
    expect([...findConflicts(occ)].sort()).toEqual(["a", "b"]);
  });
});
