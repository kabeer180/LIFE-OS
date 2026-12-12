import { describe, expect, it } from "vitest";
import { autoSchedule, freeSlots, mergeIntervals, workload } from "./schedule";

const h = (hours: number, minutes = 0) => hours * 60 + minutes;

describe("freeSlots", () => {
  it("finds the gaps between commitments inside the day", () => {
    const busy = [
      { start: h(10), end: h(11) },
      { start: h(10, 30), end: h(12) },
      { start: h(15), end: h(16) },
    ];
    expect(freeSlots(h(9), h(18), busy)).toEqual([
      { start: h(9), end: h(10) },
      { start: h(12), end: h(15) },
      { start: h(16), end: h(18) },
    ]);
  });

  it("drops gaps shorter than the minimum and handles events outside the window", () => {
    const busy = [
      { start: h(6), end: h(9, 10) },
      { start: h(9, 20), end: h(11) },
      { start: h(20), end: h(23) },
    ];
    expect(freeSlots(h(9), h(18), busy)).toEqual([{ start: h(11), end: h(18) }]);
  });

  it("returns nothing for an empty or inverted window", () => {
    expect(freeSlots(h(18), h(9), [])).toEqual([]);
  });
});

describe("mergeIntervals", () => {
  it("merges touching intervals", () => {
    expect(mergeIntervals([{ start: 60, end: 120 }, { start: 120, end: 180 }])).toEqual([{ start: 60, end: 180 }]);
  });
});

describe("autoSchedule", () => {
  it("places tasks in order into the first slot with room, snapping and leaving gaps", () => {
    const slots = [
      { start: h(9, 2), end: h(10) },
      { start: h(12), end: h(15) },
    ];
    const r = autoSchedule(
      [
        { id: "a", minutes: 45 },
        { id: "b", minutes: 90 },
        { id: "c", minutes: null },
        { id: "d", minutes: 240 },
      ],
      slots,
    );
    expect(r.placed).toEqual([
      { id: "a", start: h(9, 5), end: h(9, 50), estimated: false },
      { id: "b", start: h(12), end: h(13, 30), estimated: false },
      { id: "c", start: h(13, 35), end: h(14, 5), estimated: true },
    ]);
    expect(r.unplaced).toEqual(["d"]);
  });
});

describe("workload", () => {
  it("compares planned minutes with free time", () => {
    expect(workload([60, null, 90], [{ start: 0, end: 120 }])).toEqual({ planned: 180, available: 120, over: 60, unestimated: 1 });
  });
});
