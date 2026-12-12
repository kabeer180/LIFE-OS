"use client";

import * as React from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Repeat } from "lucide-react";
import { toast } from "sonner";
import { PriorityMark } from "@/components/ui/misc";
import { relativeDayLabel } from "@/lib/time/zone";
import { cn } from "@/lib/utils";
import { setTaskStatus } from "@/server/actions/tasks";

export type BoardTask = {
  id: string;
  title: string;
  status: string;
  priority: number;
  due_date: string | null;
  recurrence_rule: string | null;
  project?: { name: string } | null;
};

const COLUMNS = [
  { status: "todo", title: "To do" },
  { status: "in_progress", title: "In progress" },
  { status: "done", title: "Done" },
] as const;

/**
 * A three-column board. Cards move by dragging, or with the arrow buttons
 * (which also work from the keyboard and on touch screens).
 */
export function TaskBoard({ tasks, today, showProject = true }: { tasks: BoardTask[]; today: string; showProject?: boolean }) {
  const [optimistic, applyMove] = React.useOptimistic(tasks, (state, move: { id: string; status: string }) =>
    state.map((t) => (t.id === move.id ? { ...t, status: move.status } : t)),
  );
  const [, start] = React.useTransition();
  const [dragOver, setDragOver] = React.useState<string | null>(null);

  const move = (task: BoardTask, status: string) => {
    if (task.status === status) return;
    start(async () => {
      applyMove({ id: task.id, status });
      const r = await setTaskStatus({ id: task.id, status });
      if (!r.ok) toast.error(r.message ?? "Couldn't move the task.");
      else if (r.message) toast.success(r.message);
    });
  };

  return (
    <div className="grid gap-4 md:grid-cols-3">
      {COLUMNS.map((col, ci) => {
        const cards = optimistic.filter((t) => t.status === col.status);
        return (
          <section
            key={col.status}
            aria-labelledby={`col-${col.status}`}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(col.status);
            }}
            onDragLeave={() => setDragOver((s) => (s === col.status ? null : s))}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(null);
              const id = e.dataTransfer.getData("text/task-id");
              const task = optimistic.find((t) => t.id === id);
              if (task) move(task, col.status);
            }}
            className={cn(
              "flex min-h-40 flex-col rounded-[var(--radius-panel)] border bg-surface-1 p-2 transition-colors",
              dragOver === col.status ? "border-brass/60" : "border-line",
            )}
          >
            <h3 id={`col-${col.status}`} className="flex items-baseline justify-between px-2 pb-2 pt-1 text-sm font-semibold text-ink-1">
              {col.title}
              <span className="font-numeric text-[12px] font-normal text-ink-3">{cards.length}</span>
            </h3>
            {cards.length === 0 ? (
              <p className="px-2 py-4 text-[13px] text-ink-4">{col.status === "done" ? "Nothing finished in the last two weeks." : "Drop a task here."}</p>
            ) : (
              <ul className="flex flex-col gap-1.5">
                {cards.map((t) => {
                  const overdue = t.status !== "done" && t.due_date && t.due_date < today;
                  return (
                    <li
                      key={t.id}
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData("text/task-id", t.id);
                        e.dataTransfer.effectAllowed = "move";
                      }}
                      className="group rounded-[var(--radius-control)] border border-line bg-surface-2 p-2.5 hover:border-line-strong"
                    >
                      <Link href={`/tasks/${t.id}`} className={cn("block text-sm leading-snug hover:underline", t.status === "done" ? "text-ink-3 line-through" : "text-ink-1")}>
                        {t.title}
                      </Link>
                      <div className="mt-2 flex items-center gap-2 text-[12px] text-ink-3">
                        {t.status !== "done" && <PriorityMark priority={t.priority} />}
                        {t.recurrence_rule && <Repeat aria-label="Repeats" className="size-3 text-ink-4" />}
                        {t.due_date && <span className={cn("font-numeric", overdue && "text-signal")}>{relativeDayLabel(t.due_date, today)}</span>}
                        {showProject && t.project?.name && <span className="truncate">{t.project.name}</span>}
                        <span className="ml-auto flex gap-0.5">
                          {ci > 0 && (
                            <button
                              type="button"
                              onClick={() => move(t, COLUMNS[ci - 1].status)}
                              className="grid size-6 place-items-center rounded text-ink-4 hover:bg-surface-3 hover:text-ink-1"
                              aria-label={`Move “${t.title}” to ${COLUMNS[ci - 1].title}`}
                            >
                              <ChevronLeft className="size-3.5" />
                            </button>
                          )}
                          {ci < COLUMNS.length - 1 && (
                            <button
                              type="button"
                              onClick={() => move(t, COLUMNS[ci + 1].status)}
                              className="grid size-6 place-items-center rounded text-ink-4 hover:bg-surface-3 hover:text-ink-1"
                              aria-label={`Move “${t.title}” to ${COLUMNS[ci + 1].title}`}
                            >
                              <ChevronRight className="size-3.5" />
                            </button>
                          )}
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}
