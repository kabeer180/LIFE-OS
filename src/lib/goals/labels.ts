/** Labels shared by the goal pages (server) and the goal form (client). */
export const PROGRESS_MODES = [
  { value: "milestones", label: "Milestones", hint: "Progress is the share of milestones you've reached." },
  { value: "tasks", label: "Linked tasks", hint: "Progress is the share of this goal's tasks that are done." },
  { value: "metric", label: "A number", hint: "Track a number toward a target, like savings or kilometres run." },
  { value: "manual", label: "My own estimate", hint: "You set the percentage yourself when you check in." },
] as const;

export const HORIZON_LABELS: Record<string, string> = { short: "This quarter", medium: "This year", long: "Long term" };
