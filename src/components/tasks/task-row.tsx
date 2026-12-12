import Link from "next/link";
import { ListChecks, Repeat } from "lucide-react";
import { relativeDayLabel, shortTime } from "@/lib/time/zone";
import { formatDuration } from "@/lib/focus/engine";
import { cn } from "@/lib/utils";
import { PriorityMark } from "@/components/ui/misc";
import { DeleteButton } from "@/components/common/delete-button";
import { TaskCheck } from "@/components/home/task-check";
import { SnoozeMenu } from "./snooze-menu";

export type TaskRowData = {
  id: string;
  title: string;
  status: string;
  priority: number;
  due_date: string | null;
  due_time: string | null;
  scheduled_date: string | null;
  estimate_minutes: number | null;
  recurrence_rule: string | null;
  tags: string[];
  project?: { name: string } | null;
  subtasks?: { status: string }[];
  checklist?: { is_done: boolean }[];
};

export const TASK_ROW_SELECT =
  "id, title, status, priority, due_date, due_time, scheduled_date, estimate_minutes, recurrence_rule, tags, completed_at, project:projects(name), checklist:checklist_items(is_done)";

/** One task in a list: complete, open, reschedule and delete. */
export function TaskRow({
  task: t,
  today,
  weekStartsOn,
  showProject = true,
}: {
  task: TaskRowData;
  today: string;
  weekStartsOn: number;
  showProject?: boolean;
}) {
  const done = t.status === "done";
  const overdue = !done && t.due_date !== null && t.due_date < today;
  const subDone = t.subtasks?.filter((s) => s.status === "done").length ?? 0;
  const subTotal = t.subtasks?.length ?? 0;
  const checkDone = t.checklist?.filter((c) => c.is_done).length ?? 0;
  const checkTotal = t.checklist?.length ?? 0;
  const meta = [
    showProject ? t.project?.name : null,
    t.status === "in_progress" ? "In progress" : null,
    t.estimate_minutes ? formatDuration(t.estimate_minutes) : null,
    !t.due_date && t.scheduled_date && !done ? `Planned ${relativeDayLabel(t.scheduled_date, today).toLowerCase()}` : null,
  ].filter(Boolean);

  return (
    <li className="group flex items-center gap-3 py-2.5">
      <TaskCheck id={t.id} title={t.title} done={done} />
      <div className="min-w-0 flex-1">
        <Link
          href={`/tasks/${t.id}`}
          className={cn(
            "block truncate text-sm hover:underline hover:decoration-ink-4 hover:underline-offset-4",
            done ? "text-ink-3 line-through decoration-ink-4" : "text-ink-1",
          )}
        >
          {t.title}
        </Link>
        {(meta.length > 0 || t.recurrence_rule || subTotal + checkTotal > 0 || t.tags.length > 0) && (
          <p className="flex min-w-0 items-center gap-2 truncate text-[12px] text-ink-3">
            {t.recurrence_rule && <Repeat aria-label="Repeats" className="size-3 shrink-0 text-ink-4" />}
            {subTotal + checkTotal > 0 && (
              <span className="inline-flex shrink-0 items-center gap-1 font-numeric">
                <ListChecks aria-hidden className="size-3 text-ink-4" />
                {subDone + checkDone}/{subTotal + checkTotal}
              </span>
            )}
            {meta.length > 0 && <span className="truncate">{meta.join(", ")}</span>}
            {t.tags.slice(0, 3).map((tag) => (
              <Link key={tag} href={`/tasks?tag=${encodeURIComponent(tag)}`} className="shrink-0 text-ink-4 hover:text-ink-2">
                #{tag}
              </Link>
            ))}
          </p>
        )}
      </div>
      {!done && <PriorityMark priority={t.priority} />}
      <span className={cn("font-numeric hidden w-24 shrink-0 text-right text-[12px] sm:block", overdue ? "text-signal" : "text-ink-3")}>
        {t.due_date ? `${relativeDayLabel(t.due_date, today)}${t.due_time ? ` ${shortTime(t.due_time)}` : ""}` : ""}
      </span>
      <div className="flex shrink-0 items-center opacity-100 transition-opacity sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100">
        {!done && <SnoozeMenu id={t.id} title={t.title} today={today} weekStartsOn={weekStartsOn} hasDate={!!t.due_date} />}
        <DeleteButton kind="task" id={t.id} title={t.title} />
      </div>
    </li>
  );
}
