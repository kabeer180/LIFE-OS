"use client";

import * as React from "react";
import Link from "next/link";
import { DropdownMenu } from "radix-ui";
import { Archive, Check, Flame, Minus, MoreHorizontal, Pencil, Plus, RotateCcw, Trophy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/ui/misc";
import { DeleteButton } from "@/components/common/delete-button";
import type { DayStatus, HeatCell } from "@/lib/habits/stats";
import { cn, pluralize } from "@/lib/utils";
import { logHabit, setHabitArchived } from "@/server/actions/habits";
import { EditHabitDialog, type HabitValues } from "./habit-form";

export type HabitCardData = HabitValues & {
  archived: boolean;
  goal: { id: string; title: string } | null;
  streak: number;
  best: number;
  rate: number | null;
  /** The last seven days, oldest first, today last. */
  recent: { date: string; status: DayStatus; count: number; label: string }[];
  /** This week's total, for weekly habits. */
  weekTotal: number;
  heat: HeatCell[][];
};

const itemClass =
  "flex h-8 cursor-default items-center gap-2 rounded-md px-2.5 text-sm text-ink-2 outline-none data-[highlighted]:bg-surface-2 data-[highlighted]:text-ink-1 [&_svg]:size-4";

const STATUS_TEXT: Record<DayStatus, string> = {
  done: "Done",
  partial: "Partly done",
  skipped: "Rest day (skipped)",
  missed: "Missed",
  pending: "Not done yet",
  rest: "Not scheduled",
  before: "Before the habit started",
  future: "Upcoming",
};

/** "Mon", "Tue"… for a plain YYYY-MM-DD date, the same on server and client. */
function weekdayShort(date: string) {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" });
}

function cellClass(status: DayStatus) {
  switch (status) {
    case "done":
      return "bg-lume";
    case "partial":
      return "bg-lume/40";
    case "skipped":
      return "bg-ink-4/40";
    case "missed":
      return "bg-surface-3";
    case "pending":
      return "border border-brass/60 bg-transparent";
    case "rest":
      return "border border-line bg-transparent";
    default:
      return "bg-transparent";
  }
}

export function HabitCard({
  habit,
  today,
  goals,
  weekStartsOn,
}: {
  habit: HabitCardData;
  today: string;
  goals: { id: string; title: string }[];
  weekStartsOn: number;
}) {
  const [pending, start] = React.useTransition();
  const [editing, setEditing] = React.useState(false);
  const todayCell = habit.recent[habit.recent.length - 1];
  const daily = habit.cadence === "daily";
  const todayCount = todayCell?.count ?? 0;
  const doneToday = todayCell?.status === "done";
  const skippedToday = todayCell?.status === "skipped";

  const act = (date: string, action: "done" | "increment" | "decrement" | "skip" | "clear", success?: string) =>
    start(async () => {
      const r = await logHabit({ habitId: habit.id, date, action });
      if (!r.ok) toast.error(r.message ?? "Couldn't update the habit.");
      else if (success) toast.success(success);
    });

  const archive = (archived: boolean) =>
    start(async () => {
      const r = await setHabitArchived({ id: habit.id, archived });
      if (r.ok) toast.success(r.message);
      else toast.error(r.message);
    });

  const schedule = daily
    ? `${habit.target_count > 1 ? `${habit.target_count}× ` : ""}${habit.weekdays.length === 0 || habit.weekdays.length === 7 ? "every day" : `${pluralize(habit.weekdays.length, "day")} a week`}`
    : `${habit.target_count}× a week`;

  return (
    <Panel className={cn("flex flex-col gap-4 p-4", habit.archived && "opacity-70")} aria-label={habit.name}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex items-center gap-2">
            <span aria-hidden className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: habit.color ?? "var(--color-lume)" }} />
            <h3 className="truncate text-[15px] font-semibold text-ink-1">{habit.name}</h3>
          </div>
          <p className="text-[12px] text-ink-3">
            {schedule}
            {habit.reminder_time ? ` · reminder ${habit.reminder_time.slice(0, 5)}` : ""}
            {habit.goal && (
              <>
                {" · "}
                <Link href={`/goals/${habit.goal.id}`} className="hover:text-ink-1">
                  {habit.goal.title}
                </Link>
              </>
            )}
          </p>
        </div>
        <DropdownMenu.Root>
          <DropdownMenu.Trigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label={`More for “${habit.name}”`} className="text-ink-4 hover:text-ink-1">
              <MoreHorizontal />
            </Button>
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content
              align="end"
              sideOffset={6}
              className="z-50 w-48 rounded-[var(--radius-panel)] border border-line bg-surface-1 p-1.5 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.9)] data-[state=open]:animate-fade-in"
            >
              <DropdownMenu.Item className={itemClass} onSelect={() => setEditing(true)}>
                <Pencil /> Edit
              </DropdownMenu.Item>
              <DropdownMenu.Item className={itemClass} onSelect={() => archive(!habit.archived)}>
                {habit.archived ? <RotateCcw /> : <Archive />} {habit.archived ? "Restore" : "Archive"}
              </DropdownMenu.Item>
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
      </div>

      {!habit.archived && (
        <div className="flex flex-wrap items-center gap-2">
          {daily && habit.target_count === 1 ? (
            <Button
              variant={doneToday ? "secondary" : "primary"}
              size="sm"
              disabled={pending}
              aria-pressed={doneToday}
              onClick={() => act(today, doneToday ? "clear" : "done")}
              className={cn(doneToday && "border-lume/50 text-lume")}
            >
              <Check /> {doneToday ? "Done today" : "Mark done"}
            </Button>
          ) : (
            <div className="flex items-center gap-1.5" role="group" aria-label={daily ? "Today's count" : "This week's count"}>
              <Button variant="secondary" size="icon-sm" disabled={pending || todayCount === 0} aria-label="One fewer" onClick={() => act(today, "decrement")}>
                <Minus />
              </Button>
              <span className="font-numeric min-w-16 text-center text-sm text-ink-1" aria-live="polite">
                {daily ? `${todayCount} / ${habit.target_count}` : `${habit.weekTotal} / ${habit.target_count}`}
                <span className="block text-[11px] text-ink-4">{daily ? "today" : "this week"}</span>
              </span>
              <Button variant="secondary" size="icon-sm" disabled={pending} aria-label="One more" onClick={() => act(today, "increment")}>
                <Plus />
              </Button>
            </div>
          )}
          {daily && !doneToday && (
            <Button
              variant="ghost"
              size="sm"
              disabled={pending}
              aria-pressed={skippedToday}
              onClick={() => act(today, skippedToday ? "clear" : "skip", skippedToday ? undefined : "Rest day logged. Your streak is safe.")}
              className="text-ink-3"
            >
              {skippedToday ? "Undo rest day" : "Rest day"}
            </Button>
          )}
        </div>
      )}

      <dl className="grid grid-cols-3 gap-2 text-[12px]">
        <div>
          <dt className="text-ink-4">Streak</dt>
          <dd className="font-numeric flex items-center gap-1 text-base text-ink-1">
            <Flame className={cn("size-4", habit.streak > 0 ? "text-brass" : "text-ink-4")} aria-hidden />
            {habit.streak}
            <span className="text-[12px] text-ink-4">{daily ? (habit.streak === 1 ? "day" : "days") : habit.streak === 1 ? "week" : "weeks"}</span>
          </dd>
        </div>
        <div>
          <dt className="text-ink-4">Best</dt>
          <dd className="font-numeric flex items-center gap-1 text-base text-ink-1">
            <Trophy className="size-4 text-ink-4" aria-hidden />
            {habit.best}
          </dd>
        </div>
        <div>
          <dt className="text-ink-4">Last 30 days</dt>
          <dd className="font-numeric text-base text-ink-1">{habit.rate == null ? "—" : `${Math.round(habit.rate * 100)}%`}</dd>
        </div>
      </dl>

      <div>
        <p className="mb-1.5 text-[12px] text-ink-4">Last 7 days. Click a day to correct it.</p>
        <ol className="grid grid-cols-7 gap-1.5">
          {habit.recent.map((d) => (
            <li key={d.date}>
              <DropdownMenu.Root>
                <DropdownMenu.Trigger asChild disabled={habit.archived || d.status === "before"}>
                  <button
                    type="button"
                    className="flex w-full flex-col items-center gap-1 rounded-md py-1 text-[11px] text-ink-3 outline-none hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-brass disabled:cursor-default disabled:hover:bg-transparent"
                    aria-label={`${d.label}: ${STATUS_TEXT[d.status]}${d.count > 1 ? `, ${d.count} times` : ""}`}
                  >
                    <span className={cn(d.date === today && "text-ink-1")}>{d.date === today ? "Today" : weekdayShort(d.date)}</span>
                    <span className={cn("flex size-6 items-center justify-center rounded-md text-[10px] font-medium text-brass-ink", cellClass(d.status))}>
                      {d.count > 1 ? d.count : ""}
                    </span>
                  </button>
                </DropdownMenu.Trigger>
                <DropdownMenu.Portal>
                  <DropdownMenu.Content
                    sideOffset={4}
                    className="z-50 w-44 rounded-[var(--radius-panel)] border border-line bg-surface-1 p-1.5 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.9)] data-[state=open]:animate-fade-in"
                  >
                    <DropdownMenu.Label className="px-2.5 py-1 text-[12px] text-ink-4">{d.label}</DropdownMenu.Label>
                    <DropdownMenu.Item className={itemClass} onSelect={() => act(d.date, "done")}>
                      <Check /> Done
                    </DropdownMenu.Item>
                    <DropdownMenu.Item className={itemClass} onSelect={() => act(d.date, "increment")}>
                      <Plus /> One more
                    </DropdownMenu.Item>
                    {d.count > 0 && (
                      <DropdownMenu.Item className={itemClass} onSelect={() => act(d.date, "decrement")}>
                        <Minus /> One fewer
                      </DropdownMenu.Item>
                    )}
                    <DropdownMenu.Item className={itemClass} onSelect={() => act(d.date, "skip")}>
                      Rest day
                    </DropdownMenu.Item>
                    <DropdownMenu.Item className={itemClass} onSelect={() => act(d.date, "clear")}>
                      Clear
                    </DropdownMenu.Item>
                  </DropdownMenu.Content>
                </DropdownMenu.Portal>
              </DropdownMenu.Root>
            </li>
          ))}
        </ol>
      </div>

      <details className="group">
        <summary className="cursor-pointer list-none text-[12px] text-ink-3 hover:text-ink-1 [&::-webkit-details-marker]:hidden">
          <span className="group-open:hidden">Show 6 months</span>
          <span className="hidden group-open:inline">Hide history</span>
        </summary>
        <div className="mt-2 overflow-x-auto pb-1">
          <div className="flex gap-[3px]" role="img" aria-label={`${habit.name}: last six months`}>
            {habit.heat.map((week) => (
              <div key={week[0].date} className="flex flex-col gap-[3px]">
                {week.map((c) => (
                  <span key={c.date} title={`${c.date}: ${STATUS_TEXT[c.status]}${c.count > 1 ? ` (${c.count})` : ""}`} className={cn("size-2.5 rounded-[2px]", cellClass(c.status))} />
                ))}
              </div>
            ))}
          </div>
        </div>
      </details>

      {habit.archived && (
        <div className="flex items-center justify-between gap-2 border-t border-line pt-3">
          <p className="text-[12px] text-ink-3">Archived. History is kept; no reminders.</p>
          <DeleteButton kind="habit" id={habit.id} title={habit.name} label="Delete" />
        </div>
      )}

      <EditHabitDialog habit={habit} goals={goals} weekStartsOn={weekStartsOn} open={editing} onOpenChange={setEditing} />
    </Panel>
  );
}
