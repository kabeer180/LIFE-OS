import { Suspense } from "react";
import type { Metadata } from "next";
import { getOnboardedViewer } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { addDays, dayBoundsUtc, relativeDayLabel, shortTime, todayInZone } from "@/lib/time/zone";
import { formatDuration } from "@/lib/focus/engine";
import { cn, pluralize } from "@/lib/utils";
import { EmptyState, PriorityMark, Skeleton } from "@/components/ui/misc";
import { PageHeader } from "@/components/common/page-header";
import { DeleteButton } from "@/components/common/delete-button";
import { CaptureButton } from "@/components/home/capture-button";
import { TaskCheck } from "@/components/home/task-check";

export const metadata: Metadata = { title: "Tasks" };

export default function TasksPage() {
  return (
    <div className="mx-auto flex max-w-[960px] flex-col gap-8 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <PageHeader
        title="Tasks"
        description="Open tasks grouped by deadline. Kanban, subtasks, recurrence and editing arrive in phase 2."
        actions={<CaptureButton kind="task" label="New task" variant="primary" size="md" />}
      />
      <Suspense fallback={<Skeleton className="h-96" />}>
        <TaskGroups />
      </Suspense>
    </div>
  );
}

type Row = {
  id: string;
  title: string;
  status: string;
  priority: number;
  due_date: string | null;
  due_time: string | null;
  scheduled_date: string | null;
  estimate_minutes: number | null;
  completed_at: string | null;
  project: { name: string } | null;
};

async function TaskGroups() {
  const viewer = await getOnboardedViewer();
  const today = todayInZone(viewer.timeZone);
  const weekAgo = dayBoundsUtc(addDays(today, -7), viewer.timeZone).start;
  const supabase = await createClient();

  const [open, done] = await Promise.all([
    supabase
      .from("tasks")
      .select("id, title, status, priority, due_date, due_time, scheduled_date, estimate_minutes, completed_at, project:projects(name)")
      .in("status", ["todo", "in_progress"])
      .order("due_date", { ascending: true, nullsFirst: false })
      .order("priority", { ascending: false })
      .limit(500),
    supabase
      .from("tasks")
      .select("id, title, status, priority, due_date, due_time, scheduled_date, estimate_minutes, completed_at, project:projects(name)")
      .eq("status", "done")
      .gte("completed_at", weekAgo.toISOString())
      .order("completed_at", { ascending: false })
      .limit(30),
  ]);
  if (open.error || done.error) throw new Error((open.error ?? done.error)!.message);

  const rows = (open.data ?? []) as Row[];
  const groups: { key: string; title: string; rows: Row[]; tone?: "signal" }[] = [
    { key: "overdue", title: "Overdue", rows: rows.filter((t) => t.due_date && t.due_date < today), tone: "signal" },
    { key: "today", title: "Today", rows: rows.filter((t) => t.due_date === today || (!t.due_date && t.scheduled_date && t.scheduled_date <= today)) },
    { key: "upcoming", title: "Upcoming", rows: rows.filter((t) => t.due_date && t.due_date > today) },
    { key: "someday", title: "No date", rows: rows.filter((t) => !t.due_date && !(t.scheduled_date && t.scheduled_date <= today)) },
  ];

  if (rows.length === 0 && (done.data ?? []).length === 0) {
    return (
      <EmptyState
        title="No tasks yet."
        body="Press C anywhere to capture a task. Give it a deadline and priority, and LifeOS will rank it on your Home screen."
        action={<CaptureButton kind="task" label="Add your first task" />}
      />
    );
  }

  return (
    <div className="flex flex-col gap-8">
      {groups
        .filter((g) => g.rows.length > 0)
        .map((g) => (
          <section key={g.key} aria-labelledby={`group-${g.key}`}>
            <h3 id={`group-${g.key}`} className={cn("mb-2 flex items-baseline gap-2 text-[15px] font-semibold", g.tone === "signal" ? "text-signal" : "text-ink-1")}>
              {g.title}
              <span className="text-sm font-normal text-ink-3">{pluralize(g.rows.length, "task")}</span>
            </h3>
            <ul className="divide-y divide-line border-y border-line">
              {g.rows.map((t) => (
                <TaskRow key={t.id} task={t} today={today} />
              ))}
            </ul>
          </section>
        ))}
      {(done.data ?? []).length > 0 && (
        <section aria-labelledby="group-done">
          <h3 id="group-done" className="mb-2 flex items-baseline gap-2 text-[15px] font-semibold text-ink-2">
            Completed this week
            <span className="text-sm font-normal text-ink-3">{pluralize(done.data!.length, "task")}</span>
          </h3>
          <ul className="divide-y divide-line border-y border-line">
            {(done.data as Row[]).map((t) => (
              <TaskRow key={t.id} task={t} today={today} />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function TaskRow({ task: t, today }: { task: Row; today: string }) {
  const done = t.status === "done";
  const overdue = !done && t.due_date !== null && t.due_date < today;
  return (
    <li className="group flex items-center gap-3 py-2.5">
      <TaskCheck id={t.id} title={t.title} done={done} />
      <div className="min-w-0 flex-1">
        <p className={cn("truncate text-sm", done ? "text-ink-3 line-through decoration-ink-4" : "text-ink-1")}>{t.title}</p>
        <p className="truncate text-[12px] text-ink-3">
          {[t.project?.name, t.status === "in_progress" ? "In progress" : null, t.estimate_minutes ? formatDuration(t.estimate_minutes) : null]
            .filter(Boolean)
            .join(", ")}
        </p>
      </div>
      {!done && <PriorityMark priority={t.priority} />}
      <span className={cn("font-numeric w-28 shrink-0 text-right text-[12px]", overdue ? "text-signal" : "text-ink-3")}>
        {t.due_date ? `${relativeDayLabel(t.due_date, today)}${t.due_time ? ` ${shortTime(t.due_time)}` : ""}` : ""}
      </span>
      <DeleteButton kind="task" id={t.id} title={t.title} />
    </li>
  );
}
