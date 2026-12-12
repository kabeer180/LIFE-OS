import { Suspense } from "react";
import type { Metadata } from "next";
import { getOnboardedViewer } from "@/lib/auth/session";
import { createClient, type SupabaseServerClient } from "@/lib/supabase/server";
import { addDays, dayBoundsUtc, todayInZone } from "@/lib/time/zone";
import { cn, pluralize } from "@/lib/utils";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { PageHeader } from "@/components/common/page-header";
import { CaptureButton } from "@/components/home/capture-button";
import { TaskRow, TASK_ROW_SELECT, type TaskRowData } from "@/components/tasks/task-row";
import { TaskFilters } from "@/components/tasks/task-filters";
import { TaskBoard } from "@/components/tasks/task-board";
import { withSubtasks } from "@/server/queries/tasks";

export const metadata: Metadata = { title: "Tasks" };

type Params = Awaited<PageProps<"/tasks">["searchParams"]>;

export default function TasksPage({ searchParams }: PageProps<"/tasks">) {
  return (
    <div className="mx-auto flex max-w-[1080px] flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <PageHeader
        title="Tasks"
        description="Everything you need to do. Open a task to edit it, add subtasks and a checklist, or set it to repeat."
        actions={<CaptureButton kind="task" label="New task" variant="primary" size="md" />}
      />
      <Suspense fallback={<Skeleton className="h-96" />}>
        <TaskView searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

function one(v: string | string[] | undefined) {
  return Array.isArray(v) ? v[0] : v;
}

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function escapeLike(q: string) {
  return `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}

type Filters = { project?: string; tag?: string; priority?: number; q?: string };

function readFilters(p: Params): Filters {
  const project = one(p.project);
  const tag = one(p.tag)?.trim().toLowerCase().slice(0, 40);
  const priority = Number(one(p.priority));
  const q = one(p.q)?.trim().slice(0, 100);
  return {
    project: project === "none" || (project && uuid.test(project)) ? project : undefined,
    tag: tag || undefined,
    priority: priority >= 1 && priority <= 4 ? priority : undefined,
    q: q || undefined,
  };
}

function baseQuery(supabase: SupabaseServerClient, f: Filters) {
  let query = supabase.from("tasks").select(TASK_ROW_SELECT);
  if (!f.q) query = query.is("parent_task_id", null);
  if (f.project === "none") query = query.is("project_id", null);
  else if (f.project) query = query.eq("project_id", f.project);
  if (f.tag) query = query.contains("tags", [f.tag]);
  if (f.priority) query = query.eq("priority", f.priority);
  if (f.q) query = query.ilike("title", escapeLike(f.q));
  return query;
}

async function TaskView({ searchParams }: { searchParams: PageProps<"/tasks">["searchParams"] }) {
  const params = await searchParams;
  const viewer = await getOnboardedViewer();
  const today = todayInZone(viewer.timeZone);
  const weekStartsOn = viewer.profile.week_starts_on;
  const supabase = await createClient();
  const f = readFilters(params);
  const view = one(params.view) === "board" ? "board" : "list";
  const status = one(params.status);
  const filtered = Boolean(f.project || f.tag || f.priority || f.q);

  const [projectsRes, tagsRes] = await Promise.all([
    supabase.from("projects").select("id, name").neq("status", "archived").order("name"),
    supabase.from("tasks").select("tags").in("status", ["todo", "in_progress"]).not("tags", "eq", "{}").limit(500),
  ]);
  const tags = Array.from(new Set((tagsRes.data ?? []).flatMap((r) => r.tags))).sort();
  const filters = <TaskFilters projects={projectsRes.data ?? []} tags={tags} />;

  if (view === "board") {
    const since = dayBoundsUtc(addDays(today, -14), viewer.timeZone).start.toISOString();
    const [open, done] = await Promise.all([
      baseQuery(supabase, f).in("status", ["todo", "in_progress"]).order("priority", { ascending: false }).order("due_date", { ascending: true, nullsFirst: false }).limit(300),
      baseQuery(supabase, f).eq("status", "done").gte("completed_at", since).order("completed_at", { ascending: false }).limit(60),
    ]);
    if (open.error || done.error) throw new Error((open.error ?? done.error)!.message);
    return (
      <>
        {filters}
        <TaskBoard tasks={[...(open.data ?? []), ...(done.data ?? [])] as TaskRowData[]} today={today} />
      </>
    );
  }

  if (status === "done" || status === "all") {
    let query = baseQuery(supabase, f);
    query = status === "done" ? query.eq("status", "done").order("completed_at", { ascending: false }) : query.order("updated_at", { ascending: false });
    const { data, error } = await query.limit(300);
    if (error) throw new Error(error.message);
    const rows = await withSubtasks(supabase, (data ?? []) as TaskRowData[]);
    return (
      <>
        {filters}
        {rows.length === 0 ? (
          <EmptyState title={status === "done" ? "No completed tasks match." : "No tasks match."} body="Try clearing a filter." />
        ) : (
          <TaskList title={status === "done" ? "Completed" : "All tasks"} rows={rows} today={today} weekStartsOn={weekStartsOn} />
        )}
      </>
    );
  }

  const weekAgo = dayBoundsUtc(addDays(today, -7), viewer.timeZone).start;
  const [open, done] = await Promise.all([
    baseQuery(supabase, f)
      .in("status", ["todo", "in_progress"])
      .order("due_date", { ascending: true, nullsFirst: false })
      .order("priority", { ascending: false })
      .limit(500),
    baseQuery(supabase, f).eq("status", "done").gte("completed_at", weekAgo.toISOString()).order("completed_at", { ascending: false }).limit(30),
  ]);
  if (open.error || done.error) throw new Error((open.error ?? done.error)!.message);

  const rows = await withSubtasks(supabase, (open.data ?? []) as TaskRowData[]);
  const doneRows = (done.data ?? []) as TaskRowData[];
  const groups: { key: string; title: string; rows: TaskRowData[]; tone?: "signal" }[] = [
    { key: "overdue", title: "Overdue", rows: rows.filter((t) => t.due_date && t.due_date < today), tone: "signal" },
    { key: "today", title: "Today", rows: rows.filter((t) => t.due_date === today || (!t.due_date && t.scheduled_date && t.scheduled_date <= today)) },
    { key: "upcoming", title: "Upcoming", rows: rows.filter((t) => t.due_date && t.due_date > today) },
    { key: "someday", title: "No date", rows: rows.filter((t) => !t.due_date && !(t.scheduled_date && t.scheduled_date <= today)) },
  ];

  if (rows.length === 0 && doneRows.length === 0) {
    return (
      <>
        {filters}
        {filtered ? (
          <EmptyState title="No tasks match these filters." body="Clear a filter to see more." />
        ) : (
          <EmptyState
            title="No tasks yet."
            body="Press C anywhere to capture a task. Type “tomorrow 6pm p1 #study” and LifeOS fills in the date, priority and tag."
            action={<CaptureButton kind="task" label="Add your first task" />}
          />
        )}
      </>
    );
  }

  return (
    <>
      {filters}
      <div className="flex flex-col gap-8">
        {groups
          .filter((g) => g.rows.length > 0)
          .map((g) => (
            <TaskList key={g.key} title={g.title} rows={g.rows} today={today} weekStartsOn={weekStartsOn} tone={g.tone} />
          ))}
        {doneRows.length > 0 && <TaskList title="Completed this week" rows={doneRows} today={today} weekStartsOn={weekStartsOn} muted />}
      </div>
    </>
  );
}

function TaskList({
  title,
  rows,
  today,
  weekStartsOn,
  tone,
  muted,
}: {
  title: string;
  rows: TaskRowData[];
  today: string;
  weekStartsOn: number;
  tone?: "signal";
  muted?: boolean;
}) {
  const id = `group-${title.toLowerCase().replace(/\s+/g, "-")}`;
  return (
    <section aria-labelledby={id}>
      <h3 id={id} className={cn("mb-2 flex items-baseline gap-2 text-[15px] font-semibold", tone === "signal" ? "text-signal" : muted ? "text-ink-2" : "text-ink-1")}>
        {title}
        <span className="text-sm font-normal text-ink-3">{pluralize(rows.length, "task")}</span>
      </h3>
      <ul className="divide-y divide-line border-y border-line">
        {rows.map((t) => (
          <TaskRow key={t.id} task={t} today={today} weekStartsOn={weekStartsOn} />
        ))}
      </ul>
    </section>
  );
}
