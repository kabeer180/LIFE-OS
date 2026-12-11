/** Turns an activity log row into a sentence a person can scan. */
const VERBS: Record<string, string> = {
  "task.created": "Added task",
  "task.completed": "Completed task",
  "task.reopened": "Reopened task",
  "task.in_progress": "Started task",
  "task.cancelled": "Cancelled task",
  "task.deleted": "Deleted task",
  "event.created": "Added event",
  "event.deleted": "Deleted event",
  "note.created": "Saved note",
  "note.deleted": "Deleted note",
  "habit.logged": "Checked off habit",
  "habit.unlogged": "Unchecked habit",
  "focus.started": "Started a focus session",
  "focus.stopped": "Stopped a focus session",
  "profile.onboarded": "Set up profile",
  "profile.updated": "Updated profile",
  "data.exported": "Exported all data",
};

export function describeActivity(action: string, summary: string | null) {
  const verb = VERBS[action];
  if (!verb) return summary ?? action;
  if (!summary || action.startsWith("focus.") || action.startsWith("profile.") || action === "data.exported") return verb;
  return `${verb} “${summary}”`;
}
