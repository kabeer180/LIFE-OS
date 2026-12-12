import { describe, expect, it } from "vitest";
import { formatDuration, recommendFocus, scoreTask, type FocusContext, type FocusTask } from "./engine";

const ctx = (over: Partial<FocusContext> = {}): FocusContext => ({
  today: "2026-12-11",
  nowMinutes: 10 * 60,
  availableMinutes: 120,
  activeGoalIds: new Set(["goal-1"]),
  ...over,
});

const task = (over: Partial<FocusTask>): FocusTask => ({
  id: over.title ?? "t",
  title: "Task",
  status: "todo",
  priority: 2,
  due_date: null,
  due_time: null,
  scheduled_date: null,
  estimate_minutes: null,
  goal_id: null,
  ...over,
});

describe("focus engine", () => {
  it("favours a task chosen in today's plan", () => {
    const planned = task({ id: "p", title: "Planned", priority: 2 });
    const other = task({ id: "o", title: "Other", priority: 3 });
    const rec = recommendFocus([other, planned], ctx({ plannedTaskIds: new Set(["p"]) }));
    expect(rec.pick?.task.id).toBe("p");
    expect(rec.pick?.reasons.some((r) => r.label.includes("top tasks"))).toBe(true);
  });

  it("returns nothing when there are no open tasks", () => {
    const rec = recommendFocus([task({ status: "done" }), task({ status: "cancelled" })], ctx());
    expect(rec.pick).toBeNull();
    expect(rec.considered).toBe(0);
  });

  it("prefers overdue work over undated high-priority work", () => {
    const rec = recommendFocus(
      [task({ title: "Refactor", priority: 3 }), task({ title: "Submit lab report", due_date: "2026-12-09" })],
      ctx(),
    );
    expect(rec.pick?.task.title).toBe("Submit lab report");
    expect(rec.pick?.reasons.map((r) => r.label)).toContain("Overdue by 2 days");
  });

  it("boosts tasks due within the next few hours", () => {
    const soon = scoreTask(task({ due_date: "2026-12-11", due_time: "11:00" }), ctx());
    const later = scoreTask(task({ due_date: "2026-12-11", due_time: "18:00" }), ctx());
    expect(soon.score).toBeGreaterThan(later.score);
    expect(soon.reasons.map((r) => r.label)).toContain("Due in 1 h");
  });

  it("explains every point it awards", () => {
    const c = scoreTask(
      task({ priority: 4, scheduled_date: "2026-12-11", status: "in_progress", goal_id: "goal-1", estimate_minutes: 60 }),
      ctx(),
    );
    expect(c.score).toBe(c.reasons.reduce((s, r) => s + r.points, 0));
    expect(c.reasons.map((r) => r.label)).toEqual([
      "Marked urgent",
      "Planned for today",
      "Already in progress",
      "Moves an active goal forward",
      "Fits the 2 h you have free",
    ]);
  });

  it("penalises long tasks when little time is free", () => {
    const tight = ctx({ availableMinutes: 20 });
    const rec = recommendFocus(
      [task({ title: "Write essay", priority: 3, estimate_minutes: 120 }), task({ title: "Reply to mentor", priority: 3, estimate_minutes: 15 })],
      tight,
    );
    expect(rec.pick?.task.title).toBe("Reply to mentor");
  });

  it("ignores goals that are not active", () => {
    const c = scoreTask(task({ goal_id: "paused-goal" }), ctx());
    expect(c.reasons.some((r) => r.label === "Moves an active goal forward")).toBe(false);
  });

  it("formats durations", () => {
    expect(formatDuration(45)).toBe("45 min");
    expect(formatDuration(60)).toBe("1 h");
    expect(formatDuration(135)).toBe("2 h 15 min");
  });
});
