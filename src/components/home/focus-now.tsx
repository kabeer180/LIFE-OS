"use client";

import * as React from "react";
import { Check, Play } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { PriorityMark } from "@/components/ui/misc";
import { useShell } from "@/components/shell/shell-context";
import { formatDuration, type FocusRecommendation } from "@/lib/focus/engine";
import { startFocus } from "@/server/actions/focus";
import { setTaskStatus } from "@/server/actions/tasks";

type Props = {
  focus: FocusRecommendation;
  timerRunning: boolean;
  runningTaskId: string | null;
  nextEvent: { title: string; startsInMin: number } | null;
};

export function FocusNow({ focus, timerRunning, runningTaskId, nextEvent }: Props) {
  const { openCapture } = useShell();
  const [pending, start] = React.useTransition();
  const pick = focus.pick;

  const run = (fn: () => Promise<{ ok: boolean; message?: string }>, success?: string) =>
    start(async () => {
      const r = await fn();
      if (!r.ok) toast.error(r.message);
      else if (r.message || success) toast.success(r.message ?? success);
    });

  return (
    <section aria-labelledby="focus-heading" className="relative overflow-hidden rounded-[var(--radius-panel)] border border-brass/30 bg-surface-1">
      <div aria-hidden className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-brass/0 via-brass to-brass/0" />
      <div className="flex flex-col gap-5 p-5 sm:p-6">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between sm:gap-3">
          <h2 id="focus-heading" className="text-[15px] font-semibold text-brass">
            What to focus on now
          </h2>
          <p className="text-[13px] text-ink-3">
            {nextEvent
              ? `${formatDuration(focus.availableMinutes)} until ${nextEvent.title}`
              : focus.availableMinutes > 0
                ? `${formatDuration(focus.availableMinutes)} left in your day`
                : "Your planned day is over"}
          </p>
        </div>

        {!pick ? (
          <div className="space-y-3">
            <p className="font-wide text-xl font-medium text-ink-2">Nothing open right now.</p>
            <p className="max-w-[52ch] text-sm text-ink-3">
              Recommendations come from your open tasks, their deadlines and priorities, your calendar, and your active goals.
              Capture a task to get one.
            </p>
            <Button variant="primary" onClick={() => openCapture("task")}>
              Capture a task
            </Button>
          </div>
        ) : (
          <>
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-[13px] text-ink-3">
                <PriorityMark priority={pick.task.priority} />
                {pick.task.project_name && <span className="truncate">{pick.task.project_name}</span>}
                {pick.task.estimate_minutes && <span>{formatDuration(pick.task.estimate_minutes)} estimated</span>}
              </div>
              <p className="font-wide text-2xl font-medium leading-snug text-ink-1 sm:text-[28px]">{pick.task.title}</p>
            </div>

            <div>
              <p className="mb-2 text-[13px] text-ink-3">Why this, now</p>
              <ul className="flex flex-wrap gap-1.5">
                {pick.reasons
                  .filter((r) => r.points > 0)
                  .sort((a, b) => b.points - a.points)
                  .map((r) => (
                    <li key={r.label} className="rounded-full border border-line bg-surface-2 px-2.5 py-1 text-[12px] text-ink-2">
                      {r.label}
                    </li>
                  ))}
              </ul>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {runningTaskId === pick.task.id ? (
                <span className="inline-flex h-9 items-center gap-2 rounded-[var(--radius-control)] border border-lume/30 bg-lume/10 px-4 text-sm text-lume">
                  <span aria-hidden className="size-1.5 animate-pulse rounded-full bg-lume" /> Focus session running
                </span>
              ) : (
                <Button
                  variant="primary"
                  disabled={pending || timerRunning}
                  title={timerRunning ? "Stop the running session first" : undefined}
                  onClick={() => run(() => startFocus({ taskId: pick.task.id }))}
                >
                  <Play /> Start focus session
                </Button>
              )}
              <Button
                variant="secondary"
                disabled={pending}
                onClick={() => run(() => setTaskStatus({ id: pick.task.id, status: "done" }), `Completed “${pick.task.title}”.`)}
              >
                <Check /> Mark done
              </Button>
            </div>

            {focus.alternatives.length > 0 && (
              <div className="border-t border-line pt-4">
                <p className="mb-2 text-[13px] text-ink-3">Then</p>
                <ul className="space-y-1.5">
                  {focus.alternatives.map((a) => (
                    <li key={a.task.id} className="flex items-center gap-2 text-sm text-ink-2">
                      <PriorityMark priority={a.task.priority} />
                      <span className="truncate">{a.task.title}</span>
                      <span className="ml-auto shrink-0 text-[12px] text-ink-3">{a.reasons.filter((r) => r.points > 0).sort((x, y) => y.points - x.points)[0]?.label}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}
        <p className="text-[12px] text-ink-4">
          Ranked from {focus.considered} open {focus.considered === 1 ? "task" : "tasks"} by deadline, priority, plans, goals and free time.
        </p>
      </div>
    </section>
  );
}
