import { describe, expect, it } from "vitest";
import {
  addDays,
  dayBoundsUtc,
  daysBetween,
  getZonedParts,
  isValidTimeZone,
  relativeDayLabel,
  todayInZone,
  weekdayOf,
  zonedTimeToUtc,
} from "./zone";

describe("time zone helpers", () => {
  it("computes today in the user's zone, not the server's", () => {
    const instant = new Date("2026-12-11T20:00:00Z");
    expect(todayInZone("UTC", instant)).toBe("2026-12-11");
    expect(todayInZone("Asia/Kolkata", instant)).toBe("2026-12-12"); // 01:30 next day
    expect(todayInZone("America/Los_Angeles", instant)).toBe("2026-12-11");
  });

  it("converts wall-clock time to UTC, including half-hour offsets", () => {
    expect(zonedTimeToUtc("2026-12-11", "09:30", "Asia/Kolkata").toISOString()).toBe("2026-12-11T04:00:00.000Z");
    expect(zonedTimeToUtc("2026-12-11", "09:30", "UTC").toISOString()).toBe("2026-12-11T09:30:00.000Z");
  });

  it("handles daylight saving time", () => {
    // New York: EDT (UTC-4) in July, EST (UTC-5) in December.
    expect(zonedTimeToUtc("2026-07-01", "12:00", "America/New_York").toISOString()).toBe("2026-07-01T16:00:00.000Z");
    expect(zonedTimeToUtc("2026-12-01", "12:00", "America/New_York").toISOString()).toBe("2026-12-01T17:00:00.000Z");
    const parts = getZonedParts(zonedTimeToUtc("2026-03-08", "12:00", "America/New_York"), "America/New_York");
    expect([parts.hour, parts.minute]).toEqual([12, 0]);
  });

  it("returns day bounds in UTC", () => {
    const { start, end } = dayBoundsUtc("2026-12-11", "Asia/Kolkata");
    expect(start.toISOString()).toBe("2026-12-10T18:30:00.000Z");
    expect(end.toISOString()).toBe("2026-12-11T18:30:00.000Z");
  });

  it("does plain date arithmetic across month and year boundaries", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2028-03-01", -1)).toBe("2028-02-29");
    expect(daysBetween("2026-12-11", "2026-12-18")).toBe(7);
    expect(daysBetween("2026-12-11", "2026-12-09")).toBe(-2);
    expect(weekdayOf("2026-12-11")).toBe(5); // Friday
  });

  it("labels days relative to today", () => {
    expect(relativeDayLabel("2026-12-11", "2026-12-11")).toBe("Today");
    expect(relativeDayLabel("2026-12-12", "2026-12-11")).toBe("Tomorrow");
    expect(relativeDayLabel("2026-12-10", "2026-12-11")).toBe("Yesterday");
    expect(relativeDayLabel("2026-12-15", "2026-12-11")).toBe("Tue 15 Dec");
  });

  it("validates time zones", () => {
    expect(isValidTimeZone("Europe/Berlin")).toBe(true);
    expect(isValidTimeZone("Mars/Olympus")).toBe(false);
  });
});
