export const EVENT_CATEGORIES = [
  { value: "class", label: "Class" },
  { value: "exam", label: "Exam" },
  { value: "meeting", label: "Meeting" },
  { value: "focus", label: "Focus block" },
  { value: "workout", label: "Workout" },
  { value: "personal", label: "Personal" },
  { value: "deadline", label: "Deadline" },
  { value: "other", label: "Other" },
] as const;

export type EventCategory = (typeof EVENT_CATEGORIES)[number]["value"];

export const CATEGORY_LABELS: Record<string, string> = Object.fromEntries(EVENT_CATEGORIES.map((c) => [c.value, c.label]));
