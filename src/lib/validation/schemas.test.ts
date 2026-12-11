import { describe, expect, it } from "vitest";
import { eventCreateSchema, noteCreateSchema, profileSchema, taskCreateSchema } from "./schemas";

describe("validation schemas", () => {
  it("normalises an empty task form", () => {
    const r = taskCreateSchema.parse({ title: "  Revise graphs ", due_date: "", due_time: "", estimate_minutes: "", project_id: "" });
    expect(r).toMatchObject({ title: "Revise graphs", priority: 2, due_date: null, due_time: null, estimate_minutes: null, project_id: null });
  });

  it("rejects a due time without a due date", () => {
    expect(taskCreateSchema.safeParse({ title: "x", due_time: "10:00" }).success).toBe(false);
  });

  it("rejects an event that ends before it starts", () => {
    const r = eventCreateSchema.safeParse({ title: "Lab", date: "2026-12-11", start_time: "14:00", end_time: "13:00" });
    expect(r.success).toBe(false);
  });

  it("accepts all-day events without times", () => {
    const r = eventCreateSchema.parse({ title: "Hackathon", date: "2026-12-11", all_day: "on" });
    expect(r.all_day).toBe(true);
  });

  it("cleans and de-duplicates note tags", () => {
    const r = noteCreateSchema.parse({ title: "RAG", tags: "AI, #rag, ai, " });
    expect(r.tags).toEqual(["ai", "rag"]);
  });

  it("only accepts http(s) links", () => {
    expect(noteCreateSchema.safeParse({ title: "x", url: "javascript:alert(1)" }).success).toBe(false);
    expect(noteCreateSchema.safeParse({ title: "x", url: "https://example.com" }).success).toBe(true);
  });

  it("validates profile time zone and day bounds", () => {
    const base = { display_name: "Kabeer", timezone: "Asia/Kolkata", currency: "inr", day_starts_at: "07:00", day_ends_at: "23:00" };
    expect(profileSchema.parse(base).currency).toBe("INR");
    expect(profileSchema.safeParse({ ...base, timezone: "Nowhere/City" }).success).toBe(false);
    expect(profileSchema.safeParse({ ...base, day_ends_at: "06:00" }).success).toBe(false);
  });
});
