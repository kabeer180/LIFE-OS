import { describe, expect, it } from "vitest";
import { credentialsSchema } from "./schemas";
import { emailSchema, goalSchema, habitSchema, passwordSchema, projectSchema } from "./planning";

describe("email fields", () => {
  it("trims and lower-cases before checking the format", () => {
    expect(emailSchema.parse({ email: "  Me@Example.COM " }).email).toBe("me@example.com");
    expect(credentialsSchema.parse({ email: " A@b.co ", password: "12345678" }).email).toBe("a@b.co");
  });
  it("rejects missing or malformed addresses", () => {
    expect(emailSchema.safeParse({ email: null }).success).toBe(false);
    expect(emailSchema.safeParse({ email: "not-an-email" }).success).toBe(false);
  });
});

describe("passwordSchema", () => {
  it("requires matching passwords of at least 8 characters", () => {
    expect(passwordSchema.safeParse({ password: "short", confirm: "short" }).success).toBe(false);
    expect(passwordSchema.safeParse({ password: "longenough", confirm: "different" }).success).toBe(false);
    expect(passwordSchema.safeParse({ password: "longenough", confirm: "longenough" }).success).toBe(true);
  });
});

describe("projectSchema", () => {
  it("accepts only http(s) links and dates in order", () => {
    expect(projectSchema.safeParse({ name: "P", repo_url: "javascript:alert(1)" }).success).toBe(false);
    expect(projectSchema.safeParse({ name: "P", repo_url: "https://github.com/x/y" }).success).toBe(true);
    expect(projectSchema.safeParse({ name: "P", start_date: "2026-12-10", target_date: "2026-12-01" }).success).toBe(false);
  });
  it("turns empty optional fields into null", () => {
    const v = projectSchema.parse({ name: "P", goal_id: "", color: "", repo_url: "" });
    expect(v.goal_id).toBeNull();
    expect(v.color).toBeNull();
    expect(v.repo_url).toBeNull();
  });
});

describe("goalSchema", () => {
  it("needs a target number when measured by a number", () => {
    expect(goalSchema.safeParse({ title: "Run", progress_mode: "metric" }).success).toBe(false);
    expect(goalSchema.safeParse({ title: "Run", progress_mode: "metric", metric_target: "100" }).data?.metric_target).toBe(100);
  });
  it("keeps manual progress between 0 and 100", () => {
    expect(goalSchema.safeParse({ title: "G", manual_progress: "120" }).success).toBe(false);
    expect(goalSchema.parse({ title: "G", manual_progress: "" }).manual_progress).toBeNull();
  });
});

describe("habitSchema", () => {
  it("keeps valid, unique weekdays in order", () => {
    expect(habitSchema.parse({ name: "Read", weekdays: ["5", "1", "1", "9", "x"] }).weekdays).toEqual([1, 5]);
  });
  it("limits the target count", () => {
    expect(habitSchema.safeParse({ name: "Read", target_count: "0" }).success).toBe(false);
    expect(habitSchema.safeParse({ name: "Read", target_count: "51" }).success).toBe(false);
  });
});
