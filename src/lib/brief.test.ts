import { describe, expect, it } from "vitest";
import { composeBrief } from "./brief";

const base = {
  dueToday: 0,
  overdue: 0,
  completedToday: 0,
  eventsToday: 0,
  nextEvent: null,
  trackedMinutesToday: 0,
  habitsDue: 0,
  habitsDone: 0,
  focusTitle: null,
};

describe("composeBrief", () => {
  it("states an empty day plainly", () => {
    expect(composeBrief(base)).toEqual(["Nothing is due today and nothing is overdue.", "Your calendar is clear today."]);
  });

  it("summarises a busy day from counts only", () => {
    const lines = composeBrief({
      ...base,
      dueToday: 3,
      overdue: 1,
      completedToday: 2,
      eventsToday: 2,
      nextEvent: { title: "DBMS lab", startsInMin: 95 },
      trackedMinutesToday: 50,
      habitsDue: 3,
      habitsDone: 1,
      focusTitle: "Finish OS assignment",
    });
    expect(lines).toEqual([
      "You have 3 tasks due today and 1 overdue.",
      "2 events today. Next is DBMS lab in 1 h 35 min.",
      "So far you've completed 2 tasks and tracked 50 min of focus.",
      "1 of 3 habits done for today.",
      "Suggested focus: Finish OS assignment.",
    ]);
  });
});
