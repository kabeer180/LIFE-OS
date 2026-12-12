import { describe, expect, it } from "vitest";
import { describeRule, formatRule, nextOccurrence, normalizeRule, occurrencesBetween, parseRule } from "./recurrence";

const rule = (s: string) => {
  const r = parseRule(s);
  if (!r) throw new Error(`bad rule ${s}`);
  return r;
};

describe("parseRule / formatRule", () => {
  it("round-trips supported rules", () => {
    for (const s of ["FREQ=DAILY", "FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,WE,FR", "FREQ=MONTHLY;UNTIL=20271231", "FREQ=DAILY;INTERVAL=3;X-FROM=COMPLETION", "FREQ=YEARLY"]) {
      expect(formatRule(rule(s))).toBe(s);
    }
  });

  it("sorts days Monday-first and drops duplicates", () => {
    expect(normalizeRule("freq=weekly;byday=su,mo,mo")).toBe("FREQ=WEEKLY;BYDAY=MO,SU");
  });

  it("rejects anything outside the subset", () => {
    for (const s of [
      "",
      "FREQ=HOURLY",
      "FREQ=DAILY;INTERVAL=0",
      "FREQ=DAILY;INTERVAL=999",
      "FREQ=DAILY;INTERVAL=1.5",
      "FREQ=DAILY;BYDAY=MO",
      "FREQ=WEEKLY;BYDAY=XX",
      "FREQ=DAILY;COUNT=3",
      "FREQ=DAILY;UNTIL=20270231",
      "FREQ=DAILY;FREQ=WEEKLY",
      "FREQ=DAILY;X-FROM=START",
      "INTERVAL=2",
    ]) {
      expect(parseRule(s), s).toBeNull();
    }
  });
});

describe("describeRule", () => {
  it("reads naturally", () => {
    expect(describeRule(rule("FREQ=DAILY"))).toBe("Every day");
    expect(describeRule(rule("FREQ=DAILY;INTERVAL=2"))).toBe("Every 2 days");
    expect(describeRule(rule("FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR"))).toBe("Every weekday");
    expect(describeRule(rule("FREQ=WEEKLY;BYDAY=MO,WE,FR"))).toBe("Every Mon, Wed and Fri");
    expect(describeRule(rule("FREQ=WEEKLY"), "2026-12-14")).toBe("Every Monday");
    expect(describeRule(rule("FREQ=MONTHLY"), "2026-12-15")).toBe("Every month on day 15");
    expect(describeRule(rule("FREQ=DAILY;INTERVAL=3;X-FROM=COMPLETION"))).toBe("3 days after each completion");
    expect(describeRule(rule("FREQ=DAILY;UNTIL=20270105"))).toBe("Every day until 5 Jan 2027");
  });
});

describe("nextOccurrence", () => {
  it("moves a daily task to tomorrow when done on time", () => {
    expect(nextOccurrence(rule("FREQ=DAILY"), "2026-12-12", "2026-12-12")).toBe("2026-12-13");
  });

  it("brings an overdue daily task back after today, not into the past", () => {
    expect(nextOccurrence(rule("FREQ=DAILY"), "2026-12-01", "2026-12-12")).toBe("2026-12-13");
  });

  it("keeps the rhythm of every-2-days rules when catching up", () => {
    // Series: 1, 3, 5, 7, 9, 11, 13 …
    expect(nextOccurrence(rule("FREQ=DAILY;INTERVAL=2"), "2026-12-01", "2026-12-12")).toBe("2026-12-13");
    expect(nextOccurrence(rule("FREQ=DAILY;INTERVAL=2"), "2026-12-01", "2026-12-11")).toBe("2026-12-13");
  });

  it("walks weekly day lists", () => {
    const mwf = rule("FREQ=WEEKLY;BYDAY=MO,WE,FR");
    expect(nextOccurrence(mwf, "2026-12-14", "2026-12-14")).toBe("2026-12-16"); // Mon -> Wed
    expect(nextOccurrence(mwf, "2026-12-18", "2026-12-18")).toBe("2026-12-21"); // Fri -> Mon
  });

  it("honours weekly intervals", () => {
    expect(nextOccurrence(rule("FREQ=WEEKLY;INTERVAL=2"), "2026-12-14", "2026-12-14")).toBe("2026-12-28");
  });

  it("completing early keeps the scheduled date's successor", () => {
    expect(nextOccurrence(rule("FREQ=MONTHLY"), "2026-12-15", "2026-12-10")).toBe("2027-01-15");
  });

  it("clamps monthly dates to short months", () => {
    expect(nextOccurrence(rule("FREQ=MONTHLY"), "2027-01-31", "2027-01-31")).toBe("2027-02-28");
    expect(nextOccurrence(rule("FREQ=YEARLY"), "2028-02-29", "2028-02-29")).toBe("2029-02-28");
  });

  it("counts from completion when asked", () => {
    expect(nextOccurrence(rule("FREQ=DAILY;INTERVAL=3;X-FROM=COMPLETION"), "2026-12-01", "2026-12-12")).toBe("2026-12-15");
  });

  it("ends the series after UNTIL", () => {
    expect(nextOccurrence(rule("FREQ=DAILY;UNTIL=20261212"), "2026-12-12", "2026-12-12")).toBeNull();
  });
});

describe("occurrencesBetween", () => {
  it("lists weekly occurrences in a range, skipping exceptions", () => {
    expect(
      occurrencesBetween(rule("FREQ=WEEKLY;BYDAY=TU,TH"), "2026-12-01", "2026-12-07", "2026-12-20", ["2026-12-10"]),
    ).toEqual(["2026-12-08", "2026-12-15", "2026-12-17"]);
  });

  it("includes the anchor even when it is not one of the listed days", () => {
    expect(occurrencesBetween(rule("FREQ=WEEKLY;BYDAY=MO"), "2026-12-12", "2026-12-12", "2026-12-21")).toEqual([
      "2026-12-12",
      "2026-12-14",
      "2026-12-21",
    ]);
  });

  it("stays cheap for long-running daily series", () => {
    expect(occurrencesBetween(rule("FREQ=DAILY;INTERVAL=3"), "2000-01-01", "2026-12-01", "2026-12-08")).toEqual([
      "2026-12-01",
      "2026-12-04",
      "2026-12-07",
    ]);
  });

  it("returns nothing before the anchor or after UNTIL", () => {
    expect(occurrencesBetween(rule("FREQ=DAILY"), "2026-12-10", "2026-12-01", "2026-12-05")).toEqual([]);
    expect(occurrencesBetween(rule("FREQ=DAILY;UNTIL=20261211"), "2026-12-10", "2026-12-01", "2026-12-31")).toEqual([
      "2026-12-10",
      "2026-12-11",
    ]);
  });
});
