import { describe, expect, it } from "vitest";
import { describeActivity } from "./activity-labels";

describe("describeActivity", () => {
  it("names the action and the item", () => {
    expect(describeActivity("task.created", "Revise OS notes")).toBe("Added task “Revise OS notes”");
    expect(describeActivity("task.deleted", "Revise OS notes")).toBe("Deleted task “Revise OS notes”");
  });
  it("uses the verb alone for account-level actions", () => {
    expect(describeActivity("focus.started", null)).toBe("Started a focus session");
    expect(describeActivity("data.exported", "Exported all LifeOS data as JSON")).toBe("Exported all data");
  });
  it("falls back to the stored summary for unknown actions", () => {
    expect(describeActivity("workflow.ran", "Morning brief")).toBe("Morning brief");
    expect(describeActivity("workflow.ran", null)).toBe("workflow.ran");
  });
});
