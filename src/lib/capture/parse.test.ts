import { describe, expect, it } from "vitest";
import { parseTaskInput, tokenKey } from "./parse";

// Wednesday 16 December 2026
const today = "2026-12-16";
const projects = [
  { id: "p1", name: "LifeOS v1" },
  { id: "p2", name: "Fitness" },
  { id: "p3", name: "Fitness challenge" },
];
const parse = (text: string, ignore?: string[]) => parseTaskInput(text, { today, projects, ignore: ignore ? new Set(ignore) : undefined });

describe("parseTaskInput", () => {
  it("leaves plain text alone", () => {
    const r = parse("Solve 3 graph problems");
    expect(r.title).toBe("Solve 3 graph problems");
    expect(r.tokens).toEqual([]);
    expect(r.due_date).toBeNull();
  });

  it("reads the full example", () => {
    const r = parse("Gym tomorrow 7am p1 #health every mon wed fri ~45m +fitness");
    expect(r.title).toBe("Gym");
    expect(r.due_date).toBe("2026-12-17");
    expect(r.due_time).toBe("07:00");
    expect(r.priority).toBe(4);
    expect(r.tags).toEqual(["health"]);
    expect(r.recurrence).toBe("FREQ=WEEKLY;BYDAY=MO,WE,FR");
    expect(r.estimate_minutes).toBe(45);
    expect(r.project).toEqual({ id: "p2", name: "Fitness" });
  });

  it("understands relative dates", () => {
    expect(parse("Call home today").due_date).toBe("2026-12-16");
    expect(parse("Pay rent day after tomorrow").due_date).toBe("2026-12-18");
    expect(parse("Plan trip in 3 days").due_date).toBe("2026-12-19");
    expect(parse("Plan trip in a week").due_date).toBe("2026-12-23");
    expect(parse("Renew in 2 months").due_date).toBe("2027-02-16");
    expect(parse("Review next week").due_date).toBe("2026-12-21");
    expect(parse("Budget next month").due_date).toBe("2027-01-01");
    expect(parse("Hike this weekend").due_date).toBe("2026-12-19");
  });

  it("finds weekdays, counting today and treating 'next' as after today", () => {
    expect(parse("Lab report wednesday").due_date).toBe("2026-12-16");
    expect(parse("Lab report next wednesday").due_date).toBe("2026-12-23");
    expect(parse("Submit by friday").due_date).toBe("2026-12-18");
    expect(parse("Submit by fri").due_date).toBe("2026-12-18");
  });

  it("does not read ordinary words as weekdays", () => {
    const r = parse("Buy sun cream");
    expect(r.title).toBe("Buy sun cream");
    expect(r.due_date).toBeNull();
    expect(parse("SAT prep").due_date).toBeNull();
  });

  it("reads explicit dates and rolls past dates into next year", () => {
    expect(parse("Exam 20 dec").due_date).toBe("2026-12-20");
    expect(parse("Exam on Jan 5").due_date).toBe("2027-01-05");
    expect(parse("Taxes 31 mar 2027").due_date).toBe("2027-03-31");
    expect(parse("Old thing 1 dec").due_date).toBe("2027-12-01");
    expect(parse("Launch 2027-02-01").due_date).toBe("2027-02-01");
    expect(parse("Bad 31 feb").due_date).toBeNull();
  });

  it("reads times only when they look like times", () => {
    expect(parse("Standup 9:30").due_time).toBe("09:30");
    expect(parse("Dinner 7.45pm").due_time).toBe("19:45");
    expect(parse("Call at 12am").due_time).toBe("00:00");
    expect(parse("Lunch noon").due_time).toBe("12:00");
    expect(parse("Meet at 16").due_time).toBe("16:00");
    expect(parse("Read 30 pages").due_time).toBeNull();
    expect(parse("Run at 5 km pace").due_time).toBeNull();
    expect(parse("Call at 5 tomorrow").due_time).toBe("05:00");
    expect(parse("Weigh in 7.30").due_time).toBeNull();
    expect(parse("Version 2.10 release").due_time).toBeNull();
    expect(parse("Invalid 25:00").due_time).toBeNull();
  });

  it("puts a time without a date on today, and tonight at 8pm", () => {
    const r = parse("Call mum 6pm");
    expect(r.due_date).toBe(today);
    expect(r.due_time).toBe("18:00");
    expect(parse("Watch lecture tonight").due_time).toBe("20:00");
    expect(parse("Watch lecture tonight 10pm").due_time).toBe("22:00");
  });

  it("maps priorities", () => {
    expect(parse("a p1").priority).toBe(4);
    expect(parse("a p4").priority).toBe(1);
    expect(parse("a !high").priority).toBe(3);
    expect(parse("a !low").priority).toBe(1);
    expect(parse("a !2").priority).toBe(3);
    expect(parse("help1 p5").priority).toBeNull();
  });

  it("collects tags without duplicates", () => {
    const r = parse("Read paper #AI #ml #ai");
    expect(r.tags).toEqual(["ai", "ml"]);
    expect(r.title).toBe("Read paper");
  });

  it("matches projects by name, preferring exact matches, and ignores unknown ones", () => {
    expect(parse("Fix bug +lifeos").project?.id).toBe("p1");
    expect(parse("Fix bug +fitness").project?.id).toBe("p2");
    expect(parse("Fix bug +fitnessch").project?.id).toBe("p3");
    const r = parse("Learn C++ +unknown");
    expect(r.project).toBeNull();
    expect(r.title).toBe("Learn C++ +unknown");
  });

  it("reads estimates", () => {
    expect(parse("Essay ~2h").estimate_minutes).toBe(120);
    expect(parse("Essay ~1.5h").estimate_minutes).toBe(90);
    expect(parse("Essay ~1h30m").estimate_minutes).toBe(90);
    expect(parse("Essay ~20 min").estimate_minutes).toBe(20);
  });

  it("reads recurrence and starts the series on the right day", () => {
    expect(parse("Water plants every day")).toMatchObject({ recurrence: "FREQ=DAILY", due_date: today, title: "Water plants" });
    expect(parse("Standup every weekday").recurrence).toBe("FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR");
    expect(parse("Laundry every saturday")).toMatchObject({ recurrence: "FREQ=WEEKLY;BYDAY=SA", due_date: "2026-12-19" });
    expect(parse("Review every 2 weeks").recurrence).toBe("FREQ=WEEKLY;INTERVAL=2");
    expect(parse("Haircut every 3 weeks after completion").recurrence).toBe("FREQ=WEEKLY;INTERVAL=3;X-FROM=COMPLETION");
    expect(parse("Backup monthly").recurrence).toBe("FREQ=MONTHLY");
    expect(parse("Clean every other day").recurrence).toBe("FREQ=DAILY;INTERVAL=2");
    expect(parse("Report every month 20 dec")).toMatchObject({ recurrence: "FREQ=MONTHLY", due_date: "2026-12-20" });
  });

  it("lets the user switch any piece off", () => {
    const r = parse("Meeting notes monday", [tokenKey("date", "monday")]);
    expect(r.due_date).toBeNull();
    expect(r.title).toBe("Meeting notes monday");
    const t = parse("Read #later", [tokenKey("tag", "#later")]);
    expect(t.tags).toEqual([]);
    expect(t.title).toBe("Read #later");
  });

  it("tidies leftover words", () => {
    expect(parse("Submit essay by tomorrow").title).toBe("Submit essay");
    expect(parse("Pay bills - tomorrow").title).toBe("Pay bills");
  });
});
