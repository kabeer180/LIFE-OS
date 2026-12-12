"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, CalendarClock, Check, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/field";
import { Panel, PriorityMark, SectionHeading } from "@/components/ui/misc";
import { formatDuration } from "@/lib/focus/engine";
import { workload, type Interval } from "@/lib/planning/schedule";
import { relativeDayLabel } from "@/lib/time/zone";
import { cn } from "@/lib/utils";
import { autoScheduleDay, savePlan } from "@/server/actions/plans";
import type { PlanTask } from "@/server/queries/plan";

const MAX_TOP = 5;

type Group = { key: string; title: string; tasks: PlanTask[] };

function groupCandidates(tasks: PlanTask[], date: string, chosen: Set<string>): Group[] {
  const left = tasks.filter((t) => !chosen.has(t.id));
  const used = new Set<string>();
  const take = (key: string, title: string, pred: (t: PlanTask) => boolean): Group => {
    const list = left.filter((t) => !used.has(t.id) && pred(t));
    list.forEach((t) => used.add(t.id));
    return { key, title, tasks: list };
  };
  return [
    take("overdue", "Overdue", (t) => !!t.due_date && t.due_date < date),
    take("due", "Due that day", (t) => t.due_date === date),
    take("planned", "Planned for that day", (t) => !!t.scheduled_date && t.scheduled_date <= date),
    take("progress", "In progress", (t) => t.status === "in_progress"),
    take("week", "Due in the next week", (t) => !!t.due_date && t.due_date > date),
    take("important", "High priority, no date", (t) => t.priority >= 3),
  ].filter((g) => g.tasks.length > 0);
}

export function PlanBoard({
  date,
  today,
  candidates,
  initialTop,
  initialIntention,
  plannedAt,
  free,
  blockedTaskIds,
}: {
  date: string;
  today: string;
  candidates: PlanTask[];
  initialTop: PlanTask[];
  initialIntention: string | null;
  plannedAt: string | null;
  free: Interval[];
  blockedTaskIds: string[];
}) {
  const [top, setTop] = React.useState<PlanTask[]>(initialTop);
  const [intention, setIntention] = React.useState(initialIntention ?? "");
  const [saving, startSave] = React.useTransition();
  const [blocking, startBlock] = React.useTransition();
  const chosen = new Set(top.map((t) => t.id));
  const groups = groupCandidates(candidates, date, chosen);
  const openTop = top.filter((t) => t.status !== "done");
  const load = workload(
    openTop.filter((t) => !blockedTaskIds.includes(t.id)).map((t) => t.estimate_minutes),
    free,
  );
  const dirty =
    top.map((t) => t.id).join() !== initialTop.map((t) => t.id).join() || (intention.trim() || null) !== (initialIntention ?? null) || !plannedAt;

  const add = (t: PlanTask) => {
    if (top.length >= MAX_TOP) {
      toast.error(`Keep it to ${MAX_TOP} top tasks. Remove one first.`);
      return;
    }
    setTop((list) => [...list, t]);
  };
  const remove = (id: string) => setTop((list) => list.filter((t) => t.id !== id));
  const shift = (i: number, d: -1 | 1) =>
    setTop((list) => {
      const next = [...list];
      const j = i + d;
      if (j < 0 || j >= next.length) return list;
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });

  const save = () =>
    startSave(async () => {
      const r = await savePlan({ date, top_task_ids: top.map((t) => t.id), intention });
      if (r.ok) toast.success(r.message);
      else toast.error(r.message);
    });

  const blockTime = () =>
    startBlock(async () => {
      const ids = openTop.filter((t) => !blockedTaskIds.includes(t.id)).map((t) => t.id);
      if (!ids.length) {
        toast.message("Every top task already has time blocked.");
        return;
      }
      if (dirty) {
        const saved = await savePlan({ date, top_task_ids: top.map((t) => t.id), intention });
        if (!saved.ok) {
          toast.error(saved.message);
          return;
        }
      }
      const r = await autoScheduleDay({ date, taskIds: ids });
      if (r.ok) toast.success(r.message, { description: r.unplaced?.length ? `Didn't fit: ${r.unplaced.join(", ")}` : undefined });
      else toast.error(r.message);
    });

  return (
    <div className="flex flex-col gap-6">
      <Panel className="p-5">
        <SectionHeading
          title="Top tasks"
          detail={`${top.length} of ${MAX_TOP}`}
          action={plannedAt ? <span className="inline-flex items-center gap-1 text-[12px] text-lume"><Check className="size-3.5" /> Planned</span> : undefined}
          className="mb-3"
        />
        {top.length === 0 ? (
          <p className="rounded-[var(--radius-control)] border border-dashed border-line px-4 py-6 text-sm text-ink-3">
            Pick up to five tasks that would make {date === today ? "today" : "that day"} a success. Start with the one that matters most.
          </p>
        ) : (
          <ol className="flex flex-col gap-1.5">
            {top.map((t, i) => (
              <li key={t.id} className="flex items-center gap-3 rounded-[var(--radius-control)] border border-line bg-surface-2 px-3 py-2">
                <span className="font-numeric w-4 text-sm text-brass">{i + 1}</span>
                <div className="min-w-0 flex-1">
                  <Link href={`/tasks/${t.id}`} className={cn("block truncate text-sm hover:underline", t.status === "done" ? "text-ink-3 line-through" : "text-ink-1")}>
                    {t.title}
                  </Link>
                  <p className="truncate text-[12px] text-ink-3">
                    {[
                      t.estimate_minutes ? formatDuration(t.estimate_minutes) : "No estimate (counted as 30 min)",
                      blockedTaskIds.includes(t.id) ? "Time blocked" : null,
                      t.status === "done" ? "Done" : null,
                    ]
                      .filter(Boolean)
                      .join(", ")}
                  </p>
                </div>
                <div className="flex shrink-0 items-center">
                  <Button variant="ghost" size="icon-sm" aria-label={`Move “${t.title}” up`} disabled={i === 0} onClick={() => shift(i, -1)}>
                    <ArrowUp />
                  </Button>
                  <Button variant="ghost" size="icon-sm" aria-label={`Move “${t.title}” down`} disabled={i === top.length - 1} onClick={() => shift(i, 1)}>
                    <ArrowDown />
                  </Button>
                  <Button variant="ghost" size="icon-sm" aria-label={`Remove “${t.title}” from the plan`} onClick={() => remove(t.id)}>
                    <X />
                  </Button>
                </div>
              </li>
            ))}
          </ol>
        )}

        <div className="mt-4 flex flex-col gap-1.5">
          <Label htmlFor="plan-intention">Intention</Label>
          <Input
            id="plan-intention"
            value={intention}
            maxLength={300}
            onChange={(e) => setIntention(e.target.value)}
            placeholder="e.g. Finish the DBMS assignment before lunch"
          />
        </div>

        {date >= today && (
          <div className="mt-4 rounded-[var(--radius-control)] border border-line bg-canvas p-3">
            <div className="flex items-baseline justify-between text-sm">
              <span className="text-ink-2">Planned work</span>
              <span className="font-numeric text-ink-1">
                {formatDuration(load.planned)} of {formatDuration(load.available)} free
              </span>
            </div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-3" aria-hidden>
              <div
                className={cn("h-full rounded-full", load.over > 0 ? "bg-signal" : "bg-brass")}
                style={{ width: `${load.available ? Math.min(100, (load.planned / load.available) * 100) : load.planned ? 100 : 0}%` }}
              />
            </div>
            {load.over > 0 ? (
              <p className="mt-2 text-[13px] text-signal">That&apos;s {formatDuration(load.over)} more than your free time. Drop a task or move a meeting.</p>
            ) : (
              <p className="mt-2 text-[13px] text-ink-3">
                Free time counts the gaps between events, inside your day hours{date === today ? ", from now" : ""}.
              </p>
            )}
          </div>
        )}

        <div className="mt-4 flex flex-wrap justify-end gap-2">
          {date >= today && (
            <Button variant="secondary" onClick={blockTime} disabled={blocking || saving || openTop.length === 0}>
              <CalendarClock /> {blocking ? "Blocking…" : "Block time in calendar"}
            </Button>
          )}
          <Button variant="primary" onClick={save} disabled={saving || blocking || !dirty}>
            {saving ? "Saving…" : plannedAt ? "Update plan" : "Save plan"}
          </Button>
        </div>
      </Panel>

      <section aria-labelledby="candidates" className="flex flex-col gap-5">
        <h3 id="candidates" className="text-[15px] font-semibold text-ink-1">
          Choose from
        </h3>
        {groups.length === 0 ? (
          <p className="text-sm text-ink-3">No other open tasks are due, planned or high priority. Capture one with C.</p>
        ) : (
          groups.map((g) => (
            <div key={g.key}>
              <h4 className={cn("mb-1.5 text-[13px] font-medium", g.key === "overdue" ? "text-signal" : "text-ink-3")}>{g.title}</h4>
              <ul className="divide-y divide-line border-y border-line">
                {g.tasks.slice(0, 12).map((t) => (
                  <li key={t.id} className="flex items-center gap-3 py-2">
                    <Button variant="ghost" size="icon-sm" aria-label={`Add “${t.title}” to the plan`} onClick={() => add(t)} disabled={top.length >= MAX_TOP}>
                      <Plus />
                    </Button>
                    <span className="min-w-0 flex-1 truncate text-sm text-ink-1">{t.title}</span>
                    <PriorityMark priority={t.priority} />
                    <span className="font-numeric w-24 shrink-0 text-right text-[12px] text-ink-3">
                      {t.estimate_minutes ? formatDuration(t.estimate_minutes) : ""}
                      {t.due_date ? ` ${relativeDayLabel(t.due_date, today)}` : ""}
                    </span>
                  </li>
                ))}
              </ul>
              {g.tasks.length > 12 && <p className="mt-1 text-[12px] text-ink-4">{g.tasks.length - 12} more in Tasks.</p>}
            </div>
          ))
        )}
      </section>
    </div>
  );
}
