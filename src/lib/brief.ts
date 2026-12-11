/**
 * Daily brief composed from the user's own data. No AI and no invented numbers:
 * every sentence is derived from counts the dashboard already shows.
 * The assistant (phase 3) adds a written briefing on top of this.
 */

import { formatDuration } from "@/lib/focus/engine";
import { pluralize } from "@/lib/utils";

export type BriefInput = {
  dueToday: number;
  overdue: number;
  completedToday: number;
  eventsToday: number;
  nextEvent: { title: string; startsInMin: number } | null;
  trackedMinutesToday: number;
  habitsDue: number;
  habitsDone: number;
  focusTitle: string | null;
};

export function composeBrief(b: BriefInput): string[] {
  const lines: string[] = [];

  if (b.dueToday === 0 && b.overdue === 0) {
    lines.push("Nothing is due today and nothing is overdue.");
  } else {
    const parts = [];
    if (b.dueToday) parts.push(`${pluralize(b.dueToday, "task")} due today`);
    if (b.overdue) parts.push(`${b.overdue} overdue`);
    lines.push(`You have ${parts.join(" and ")}.`);
  }

  if (b.eventsToday === 0) lines.push("Your calendar is clear today.");
  else if (b.nextEvent) lines.push(`${pluralize(b.eventsToday, "event")} today. Next is ${b.nextEvent.title} in ${formatDuration(b.nextEvent.startsInMin)}.`);
  else lines.push(`${pluralize(b.eventsToday, "event")} today, none left to start.`);

  if (b.completedToday > 0 || b.trackedMinutesToday > 0) {
    const parts = [];
    if (b.completedToday) parts.push(`completed ${pluralize(b.completedToday, "task")}`);
    if (b.trackedMinutesToday) parts.push(`tracked ${formatDuration(b.trackedMinutesToday)} of focus`);
    lines.push(`So far you've ${parts.join(" and ")}.`);
  }

  if (b.habitsDue > 0) lines.push(`${b.habitsDone} of ${pluralize(b.habitsDue, "habit")} done for today.`);
  if (b.focusTitle) lines.push(`Suggested focus: ${b.focusTitle}.`);
  return lines;
}
