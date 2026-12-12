import { describe, expect, it } from "vitest";
import { goalProgress, scheduleHealth, stalledDays } from "./progress";

const base = { metric_start: null, metric_target: null, metric_current: null, manual_progress: null };

describe("goalProgress", () => {
  it("uses milestones", () => {
    expect(goalProgress({ ...base, progress_mode: "milestones" }, [{ completed_at: "x" }, { completed_at: null }], [])).toBe(0.5);
    expect(goalProgress({ ...base, progress_mode: "milestones" }, [], [])).toBeNull();
  });

  it("uses a metric between start and target, in either direction", () => {
    expect(goalProgress({ ...base, progress_mode: "metric", metric_start: 0, metric_target: 100, metric_current: 25 }, [], [])).toBe(0.25);
    // Weight loss: 80 -> 70, now 75
    expect(goalProgress({ ...base, progress_mode: "metric", metric_start: 80, metric_target: 70, metric_current: 75 }, [], [])).toBe(0.5);
    expect(goalProgress({ ...base, progress_mode: "metric", metric_start: 0, metric_target: 10, metric_current: 50 }, [], [])).toBe(1);
    expect(goalProgress({ ...base, progress_mode: "metric", metric_start: 0, metric_target: null }, [], [])).toBeNull();
  });

  it("uses linked tasks, ignoring cancelled ones", () => {
    expect(goalProgress({ ...base, progress_mode: "tasks" }, [], [{ status: "done" }, { status: "todo" }, { status: "cancelled" }])).toBe(0.5);
  });

  it("uses a manual percentage", () => {
    expect(goalProgress({ ...base, progress_mode: "manual", manual_progress: 40 }, [], [])).toBe(0.4);
  });
});

describe("stalledDays", () => {
  const now = new Date("2026-12-16T12:00:00Z");
  it("flags active goals that have not moved for two weeks", () => {
    expect(stalledDays({ status: "active", progress_updated_at: "2026-12-01T12:00:00+00:00" }, now)).toBe(15);
    expect(stalledDays({ status: "active", progress_updated_at: "2026-12-10T12:00:00+00:00" }, now)).toBeNull();
    expect(stalledDays({ status: "paused", progress_updated_at: "2026-01-01T00:00:00+00:00" }, now)).toBeNull();
  });
});

describe("scheduleHealth", () => {
  const dates = { start_date: "2026-12-01", target_date: "2026-12-31", created_on: "2026-11-20" };
  it("compares progress with time elapsed", () => {
    expect(scheduleHealth(dates, 0.5, "2026-12-16").status).toBe("on_track");
    expect(scheduleHealth(dates, 0.2, "2026-12-16").status).toBe("behind");
  });
  it("reports overdue and missing dates", () => {
    expect(scheduleHealth(dates, 0.9, "2027-01-02")).toMatchObject({ status: "overdue", daysLeft: -2 });
    expect(scheduleHealth({ ...dates, target_date: null }, 0.1, "2026-12-16").status).toBe("no_dates");
    expect(scheduleHealth(dates, 0.1, "2026-12-16", true).status).toBe("done");
  });
});
