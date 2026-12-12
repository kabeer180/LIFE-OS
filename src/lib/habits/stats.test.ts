import { describe, expect, it } from "vitest";
import { bestStreak, completionRate, currentStreak, dayStatus, heatmap, indexLogs, type HabitDef, type HabitLog } from "./stats";

// Wednesday 16 December 2026
const today = "2026-12-16";
const daily: HabitDef = { cadence: "daily", target_count: 1, weekdays: [], created_on: "2026-11-01" };
const done = (date: string, count = 1): HabitLog => ({ log_date: date, count, kind: "done" });
const skip = (date: string): HabitLog => ({ log_date: date, count: 1, kind: "skip" });

describe("daily streaks", () => {
  it("counts consecutive done days and does not break on a pending today", () => {
    const logs = indexLogs([done("2026-12-13"), done("2026-12-14"), done("2026-12-15")]);
    expect(currentStreak(daily, logs, today)).toBe(3);
    const withToday = indexLogs([done("2026-12-14"), done("2026-12-15"), done(today)]);
    expect(currentStreak(daily, withToday, today)).toBe(3);
  });

  it("breaks on a missed day", () => {
    const logs = indexLogs([done("2026-12-12"), done("2026-12-13"), done("2026-12-15")]);
    expect(currentStreak(daily, logs, today)).toBe(1);
    expect(bestStreak(daily, logs, today)).toBe(2);
  });

  it("keeps the streak through planned skips without counting them", () => {
    const logs = indexLogs([done("2026-12-13"), skip("2026-12-14"), done("2026-12-15")]);
    expect(currentStreak(daily, logs, today)).toBe(2);
  });

  it("ignores days the habit is not scheduled", () => {
    const weekdaysOnly: HabitDef = { ...daily, weekdays: [1, 2, 3, 4, 5] };
    // Fri 11, (Sat 12, Sun 13 rest), Mon 14, Tue 15
    const logs = indexLogs([done("2026-12-11"), done("2026-12-14"), done("2026-12-15")]);
    expect(currentStreak(weekdaysOnly, logs, today)).toBe(3);
    expect(dayStatus(weekdaysOnly, logs, "2026-12-12", today)).toBe("rest");
  });

  it("needs the full count on multi-count habits", () => {
    const water: HabitDef = { ...daily, target_count: 8 };
    const logs = indexLogs([done("2026-12-14", 8), done("2026-12-15", 5)]);
    expect(dayStatus(water, logs, "2026-12-15", today)).toBe("partial");
    expect(currentStreak(water, logs, today)).toBe(0);
  });

  it("does not judge days before the habit existed", () => {
    const fresh: HabitDef = { ...daily, created_on: "2026-12-15" };
    const logs = indexLogs([done("2026-12-15")]);
    expect(currentStreak(fresh, logs, today)).toBe(1);
    expect(completionRate(fresh, logs, today)).toBe(1);
    expect(dayStatus(fresh, logs, "2026-12-10", today)).toBe("before");
  });

  it("reports completion over scheduled days only", () => {
    const fresh: HabitDef = { ...daily, created_on: "2026-12-12" };
    // 12 done, 13 missed, 14 skipped, 15 done, 16 pending
    const logs = indexLogs([done("2026-12-12"), skip("2026-12-14"), done("2026-12-15")]);
    expect(completionRate(fresh, logs, today)).toBeCloseTo(2 / 3);
    expect(completionRate({ ...daily, created_on: today }, indexLogs([]), today)).toBeNull();
  });
});

describe("weekly habits", () => {
  const weekly: HabitDef = { cadence: "weekly", target_count: 3, weekdays: [], created_on: "2026-11-01" };

  it("counts weeks that reached the target and keeps an unfinished current week open", () => {
    // Weeks start Monday: 30 Nov, 7 Dec, 14 Dec (current)
    const logs = indexLogs([
      done("2026-11-30"), done("2026-12-02"), done("2026-12-04"),
      done("2026-12-07"), done("2026-12-08"), done("2026-12-10"),
      done("2026-12-14"),
    ]);
    expect(currentStreak(weekly, logs, today)).toBe(2);
    expect(bestStreak(weekly, logs, today)).toBe(2);
  });

  it("includes the current week once its target is reached", () => {
    const logs = indexLogs([done("2026-12-07", 3), done("2026-12-14", 2), done("2026-12-15")]);
    expect(currentStreak(weekly, logs, today)).toBe(2);
  });

  it("respects the week start", () => {
    // With Sunday starts, Sun 13 belongs to the current week.
    const logs = indexLogs([done("2026-12-13", 3)]);
    expect(currentStreak(weekly, logs, today, 0)).toBe(1);
    expect(currentStreak(weekly, logs, today, 1)).toBe(1);
  });
});

describe("heatmap", () => {
  it("builds full weeks ending with the current one", () => {
    const grid = heatmap(daily, indexLogs([done(today)]), today, 4);
    expect(grid).toHaveLength(4);
    expect(grid.every((w) => w.length === 7)).toBe(true);
    expect(grid[3][0].date).toBe("2026-12-14");
    expect(grid[3][2]).toMatchObject({ date: today, status: "done", count: 1 });
    expect(grid[3][3].status).toBe("future");
  });
});
