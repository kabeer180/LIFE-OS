import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Repeat } from "lucide-react";
import { getOnboardedViewer } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { relativeDayLabel, shortTime, todayInZone } from "@/lib/time/zone";
import { describeRuleString } from "@/lib/recurrence";
import { describeActivity } from "@/lib/activity-labels";
import { formatDuration } from "@/lib/focus/engine";
import { localDate } from "@/lib/calendar/expand";
import { Panel, SectionHeading, Skeleton } from "@/components/ui/misc";
import { DeleteButton } from "@/components/common/delete-button";
import { BlockTimeForm, Checklist, SubtaskList, TaskEditForm, TaskStatusActions } from "@/components/tasks/task-detail";
import { currentReminderOffset } from "@/server/reminders";

export const metadata: Metadata = { title: "Task" };

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function TaskPage({ params }: PageProps<"/tasks/[id]">) {
  return (
    <div className="mx-auto flex max-w-[1080px] flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <Link href="/tasks" className="inline-flex w-fit items-center gap-1.5 text-sm text-ink-3 hover:text-ink-1">
        <ArrowLeft className="size-4" /> Tasks
      </Link>
      <Suspense fallback={<Skeleton className="h-[480px]" />}>
        <TaskDetail params={params} />
      </Suspense>
    </div>
  );
}

const STATUS_LABEL: Record<string, string> = { todo: "To do", in_progress: "In progress", done: "Done", cancelled: "Cancelled" };

async function TaskDetail({ params }: { params: PageProps<"/tasks/[id]">["params"] }) {
  const { id } = await params;
  if (!uuid.test(id)) notFound();
  const viewer = await getOnboardedViewer();
  const tz = viewer.timeZone;
  const today = todayInZone(tz);
  const supabase = await createClient();

  const { data: task, error } = await supabase
    .from("tasks")
    .select(
      "id, title, notes, status, priority, due_date, due_time, scheduled_date, estimate_minutes, project_id, goal_id, parent_task_id, tags, recurrence_rule, completed_at, created_at, project:projects(id, name), goal:goals(id, title)",
    )
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`Couldn't load the task: ${error.message}`);
  if (!task) notFound();

  const [projects, goals, subtasks, checklist, history, time, blocks, parent, offset] = await Promise.all([
    supabase.from("projects").select("id, name").neq("status", "archived").order("name"),
    supabase.from("goals").select("id, title").in("status", ["active", "paused"]).order("title"),
    supabase.from("tasks").select("id, title, status").eq("parent_task_id", id).order("created_at"),
    supabase.from("checklist_items").select("id, content, is_done").eq("task_id", id).order("position"),
    supabase.from("activity_log").select("id, action, summary, actor, created_at").eq("entity_id", id).order("created_at", { ascending: false }).limit(25),
    supabase.from("time_entries").select("duration_minutes").eq("task_id", id).not("ended_at", "is", null),
    supabase.from("calendar_events").select("id, starts_at, ends_at").eq("task_id", id).order("starts_at", { ascending: false }).limit(10),
    task.parent_task_id ? supabase.from("tasks").select("id, title").eq("id", task.parent_task_id).maybeSingle() : Promise.resolve({ data: null }),
    currentReminderOffset(supabase, "task", id),
  ]);

  const tracked = (time.data ?? []).reduce((s, e) => s + (e.duration_minutes ?? 0), 0);
  const project = task.project as { id: string; name: string } | null;
  const goal = task.goal as { id: string; title: string } | null;
  const repeat = describeRuleString(task.recurrence_rule, task.due_date ?? task.scheduled_date);
  const blockOptions = [15, 30, 45, 60, 90, 120, 180, 240];
  const defaultBlock = blockOptions.reduce((best, m) => (Math.abs(m - (task.estimate_minutes ?? 60)) < Math.abs(best - (task.estimate_minutes ?? 60)) ? m : best), 60);
  const overdue = task.status !== "done" && task.due_date && task.due_date < today;

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="flex min-w-0 flex-col gap-6">
        <div className="flex flex-col gap-3">
          {parent.data && (
            <p className="text-[13px] text-ink-3">
              Subtask of{" "}
              <Link href={`/tasks/${parent.data.id}`} className="text-ink-2 underline-offset-4 hover:underline">
                {parent.data.title}
              </Link>
            </p>
          )}
          <h2 className="font-wide text-2xl font-light tracking-tight sm:text-3xl">{task.title}</h2>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-3">
            <span className={task.status === "done" ? "text-lume" : task.status === "in_progress" ? "text-brass" : undefined}>{STATUS_LABEL[task.status] ?? task.status}</span>
            {task.due_date && (
              <span className={overdue ? "text-signal" : undefined}>
                Due {relativeDayLabel(task.due_date, today).toLowerCase()}
                {task.due_time ? ` at ${shortTime(task.due_time)}` : ""}
              </span>
            )}
            {repeat && (
              <span className="inline-flex items-center gap-1">
                <Repeat className="size-3.5" /> {repeat}
              </span>
            )}
            {project && (
              <Link href={`/projects/${project.id}`} className="hover:text-ink-1">
                {project.name}
              </Link>
            )}
            {goal && (
              <Link href={`/goals/${goal.id}`} className="hover:text-ink-1">
                Goal: {goal.title}
              </Link>
            )}
          </p>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <TaskStatusActions id={task.id} status={task.status} title={task.title} />
            <DeleteButton kind="task" id={task.id} title={task.title} redirectTo="/tasks" label="Delete" />
          </div>
        </div>

        <Panel className="p-5">
          <SectionHeading title="Details" className="mb-4" />
          <TaskEditForm
            task={{ ...task, due_time: task.due_time, tags: task.tags ?? [] }}
            projects={(projects.data ?? []).map((p) => ({ id: p.id, name: p.name }))}
            goals={(goals.data ?? []).map((g) => ({ id: g.id, name: g.title }))}
            reminderOffset={offset}
          />
        </Panel>
      </div>

      <aside className="flex flex-col gap-4">
        {!task.parent_task_id && (
          <Panel className="p-4">
            <SectionHeading title="Subtasks" detail={subtasks.data?.length ? `${subtasks.data.filter((s) => s.status === "done").length}/${subtasks.data.length}` : undefined} className="mb-3" />
            <SubtaskList parentId={task.id} subtasks={subtasks.data ?? []} />
          </Panel>
        )}
        <Panel className="p-4">
          <SectionHeading title="Checklist" className="mb-3" />
          <Checklist taskId={task.id} items={checklist.data ?? []} />
        </Panel>
        {task.status !== "done" && (
          <Panel className="p-4">
            <SectionHeading title="Block time" className="mb-3" />
            <BlockTimeForm taskId={task.id} defaultDate={task.scheduled_date && task.scheduled_date >= today ? task.scheduled_date : today} defaultMinutes={defaultBlock} />
            {(blocks.data ?? []).length > 0 && (
              <ul className="mt-3 flex flex-col gap-1 text-[13px] text-ink-3">
                {(blocks.data ?? []).slice(0, 5).map((b) => {
                  const day = localDate(Date.parse(b.starts_at), tz);
                  const fmt = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit", timeZone: tz });
                  return (
                    <li key={b.id}>
                      <Link href={`/calendar?view=day&date=${day}`} className="hover:text-ink-1">
                        {relativeDayLabel(day, today)}, {fmt(b.starts_at)}–{fmt(b.ends_at)}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>
        )}
        <Panel className="p-4">
          <SectionHeading title="Time" className="mb-2" />
          <dl className="grid grid-cols-2 gap-2 text-sm">
            <dt className="text-ink-3">Estimated</dt>
            <dd className="font-numeric text-right text-ink-1">{task.estimate_minutes ? formatDuration(task.estimate_minutes) : "None"}</dd>
            <dt className="text-ink-3">Tracked</dt>
            <dd className="font-numeric text-right text-ink-1">{tracked ? formatDuration(tracked) : "None yet"}</dd>
          </dl>
          <p className="mt-2 text-[12px] text-ink-4">Tracked time comes from focus timers you ran on this task.</p>
        </Panel>
        <Panel className="p-4">
          <SectionHeading title="History" className="mb-2" />
          {(history.data ?? []).length === 0 ? (
            <p className="text-[13px] text-ink-3">No changes recorded yet.</p>
          ) : (
            <ol className="flex flex-col gap-2">
              {(history.data ?? []).map((h) => (
                <li key={h.id} className="text-[13px] leading-snug">
                  <span className="text-ink-2">{describeActivity(h.action, null)}</span>
                  {h.actor !== "user" && <span className="text-ink-4"> (automatic)</span>}
                  <span className="block font-numeric text-[11px] text-ink-4">
                    {new Date(h.created_at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short", timeZone: tz })}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </Panel>
      </aside>
    </div>
  );
}
