import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { getOnboardedViewer } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { addDays, relativeDayLabel, todayInZone } from "@/lib/time/zone";
import { localDate } from "@/lib/calendar/expand";
import { scheduleHealth } from "@/lib/goals/progress";
import { describeActivity } from "@/lib/activity-labels";
import { formatDuration } from "@/lib/focus/engine";
import { AREA_LABELS } from "@/lib/validation/planning";
import { pluralize } from "@/lib/utils";
import { EmptyState, Panel, SectionHeading, Skeleton } from "@/components/ui/misc";
import { DeleteButton } from "@/components/common/delete-button";
import { HealthBadge, ProgressBar, healthDetail, healthTone } from "@/components/common/progress-bar";
import { CaptureButton } from "@/components/home/capture-button";
import { ProjectDialog } from "@/components/projects/project-form";
import { Milestones } from "@/components/projects/milestones";
import { StatusSelect } from "@/components/projects/status-select";
import { TaskBoard } from "@/components/tasks/task-board";
import { projectProgress } from "@/server/queries/projects";

export const metadata: Metadata = { title: "Project" };

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function ProjectPage({ params }: PageProps<"/projects/[id]">) {
  return (
    <div className="mx-auto flex max-w-[1080px] flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <Link href="/projects" className="inline-flex w-fit items-center gap-1.5 text-sm text-ink-3 hover:text-ink-1">
        <ArrowLeft className="size-4" /> Projects
      </Link>
      <Suspense fallback={<Skeleton className="h-[560px]" />}>
        <ProjectDetail params={params} />
      </Suspense>
    </div>
  );
}

async function ProjectDetail({ params }: { params: PageProps<"/projects/[id]">["params"] }) {
  const { id } = await params;
  if (!uuid.test(id)) notFound();
  const viewer = await getOnboardedViewer();
  const tz = viewer.timeZone;
  const supabase = await createClient();
  const now = new Date();
  const today = todayInZone(tz, now);

  const { data: project, error } = await supabase
    .from("projects")
    .select("id, name, description, status, area, goal_id, color, repo_url, live_url, start_date, target_date, completed_at, created_at, goal:goals(id, title)")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`Couldn't load the project: ${error.message}`);
  if (!project) notFound();

  const recentDone = new Date(now.getTime() - 30 * 86_400_000).toISOString();
  const [milestonesRes, tasksRes, goalsRes, historyRes, progressMap] = await Promise.all([
    supabase.from("milestones").select("id, title, due_date, completed_at").eq("project_id", id).order("position").order("created_at"),
    supabase
      .from("tasks")
      .select("id, title, status, priority, due_date, recurrence_rule, completed_at")
      .eq("project_id", id)
      .is("parent_task_id", null)
      .neq("status", "cancelled")
      .or(`status.neq.done,completed_at.gte.${recentDone}`)
      .order("priority", { ascending: false })
      .order("due_date", { ascending: true, nullsFirst: false })
      .limit(300),
    supabase.from("goals").select("id, title").in("status", ["active", "paused"]).order("title"),
    supabase.from("activity_log").select("id, action, summary, actor, created_at").eq("entity_id", id).order("created_at", { ascending: false }).limit(15),
    projectProgress(supabase, [id]),
  ]);
  if (tasksRes.error) throw new Error(`Couldn't load the project's tasks: ${tasksRes.error.message}`);

  const tasks = tasksRes.data ?? [];
  const taskIds = tasks.map((t) => t.id);
  const timeRes =
    taskIds.length > 0 && taskIds.length <= 150
      ? await supabase.from("time_entries").select("duration_minutes").not("ended_at", "is", null).or(`project_id.eq.${id},task_id.in.(${taskIds.join(",")})`)
      : await supabase.from("time_entries").select("duration_minutes").not("ended_at", "is", null).eq("project_id", id);
  const tracked = (timeRes.data ?? []).reduce((s, e) => s + (e.duration_minutes ?? 0), 0);

  const stats = progressMap.get(id)!;
  const health = scheduleHealth(
    { start_date: project.start_date, target_date: project.target_date, created_on: localDate(Date.parse(project.created_at), tz) },
    stats.value,
    today,
    project.status === "completed",
  );
  const goal = project.goal as { id: string; title: string } | null;
  const overdueTasks = tasks.filter((t) => t.status !== "done" && t.due_date && t.due_date < today).length;
  const dueThisWeek = tasks.filter((t) => t.status !== "done" && t.due_date && t.due_date >= today && t.due_date <= addDays(today, 7)).length;

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="flex min-w-0 flex-col gap-6">
        <header className="flex flex-col gap-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <span aria-hidden className="size-3 shrink-0 rounded-full" style={{ backgroundColor: project.color ?? "var(--color-ink-4)" }} />
              <h2 className="font-wide text-2xl font-light tracking-tight sm:text-3xl">{project.name}</h2>
            </div>
            <div className="flex items-center gap-2">
              <StatusSelect kind="project" id={project.id} status={project.status} />
              <ProjectDialog project={project} goals={goalsRes.data ?? []} />
              <DeleteButton kind="project" id={project.id} title={project.name} redirectTo="/projects" />
            </div>
          </div>
          {project.description && <p className="max-w-[70ch] whitespace-pre-line text-sm leading-relaxed text-ink-2">{project.description}</p>}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-ink-3">
            <span>{AREA_LABELS[project.area as keyof typeof AREA_LABELS] ?? project.area}</span>
            {goal && (
              <Link href={`/goals/${goal.id}`} className="hover:text-ink-1">
                Serves goal: <span className="text-ink-2">{goal.title}</span>
              </Link>
            )}
            {project.repo_url && (
              <a href={project.repo_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 hover:text-ink-1">
                Repository <ExternalLink className="size-3" />
              </a>
            )}
            {project.live_url && (
              <a href={project.live_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 hover:text-ink-1">
                Live site <ExternalLink className="size-3" />
              </a>
            )}
          </div>
        </header>

        <Panel className="flex flex-col gap-4 p-5" aria-labelledby="tasks-heading">
          <SectionHeading
            id="tasks-heading"
            title="Tasks"
            detail={pluralize(stats.openTasks, "open task")}
            action={<CaptureButton kind="task" label="Add task" defaults={{ project_id: project.id }} />}
          />
          {tasks.length === 0 ? (
            <EmptyState title="No tasks in this project" body="Add the next concrete step. Tasks you add here are linked to the project and count toward its progress." className="py-2" />
          ) : (
            <TaskBoard tasks={tasks} today={today} showProject={false} />
          )}
          {tasks.some((t) => t.status === "done") && <p className="text-[12px] text-ink-4">The Done column shows tasks finished in the last 30 days.</p>}
        </Panel>
      </div>

      <aside className="flex flex-col gap-6">
        <Panel className="flex flex-col gap-3 p-5" aria-labelledby="progress-heading">
          <div className="flex items-center justify-between gap-2">
            <h3 id="progress-heading" className="text-[15px] font-semibold text-ink-1">
              Progress
            </h3>
            <HealthBadge health={health} />
          </div>
          <p className="font-numeric text-3xl font-light text-ink-1">{stats.value == null ? "—" : `${Math.round(stats.value * 100)}%`}</p>
          <ProgressBar value={stats.value} expected={health.expected} tone={healthTone(health)} label="Project progress" />
          <p className="text-[12px] text-ink-3">
            {stats.basis}
            {health.expected != null && health.status !== "done" ? `. The tick marks where you'd be at an even pace (${Math.round(health.expected * 100)}%).` : "."}
          </p>
          <dl className="grid grid-cols-2 gap-3 border-t border-line pt-3 text-[13px]">
            <div>
              <dt className="text-ink-4">Target</dt>
              <dd className="text-ink-2">{project.target_date ? relativeDayLabel(project.target_date, today) : "Not set"}</dd>
            </div>
            <div>
              <dt className="text-ink-4">Time left</dt>
              <dd className="text-ink-2">{healthDetail(health) ?? "—"}</dd>
            </div>
            <div>
              <dt className="text-ink-4">Overdue tasks</dt>
              <dd className={overdueTasks ? "font-numeric text-signal" : "font-numeric text-ink-2"}>{overdueTasks}</dd>
            </div>
            <div>
              <dt className="text-ink-4">Due in 7 days</dt>
              <dd className="font-numeric text-ink-2">{dueThisWeek}</dd>
            </div>
            <div className="col-span-2">
              <dt className="text-ink-4">Time tracked</dt>
              <dd className="font-numeric text-ink-2">{tracked ? formatDuration(tracked) : "None yet"}</dd>
            </div>
          </dl>
        </Panel>

        <Panel className="flex flex-col gap-3 p-5" aria-labelledby="milestones-heading">
          <h3 id="milestones-heading" className="text-[15px] font-semibold text-ink-1">
            Milestones
          </h3>
          <Milestones parent={{ project_id: project.id }} items={milestonesRes.data ?? []} today={today} />
        </Panel>

        <Panel className="flex flex-col gap-3 p-5" aria-labelledby="history-heading">
          <h3 id="history-heading" className="text-[15px] font-semibold text-ink-1">
            History
          </h3>
          {(historyRes.data ?? []).length === 0 ? (
            <p className="text-[13px] text-ink-3">Changes to this project will be listed here.</p>
          ) : (
            <ol className="flex flex-col gap-2">
              {(historyRes.data ?? []).map((h) => (
                <li key={h.id} className="flex items-baseline justify-between gap-3 text-[13px]">
                  <span className="min-w-0 truncate text-ink-2">{describeActivity(h.action, h.summary)}</span>
                  <time dateTime={h.created_at} className="shrink-0 text-[12px] text-ink-4">
                    {relativeDayLabel(localDate(Date.parse(h.created_at), tz), today)}
                  </time>
                </li>
              ))}
            </ol>
          )}
        </Panel>
      </aside>
    </div>
  );
}
