import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, ArrowLeft, Flame, FolderKanban } from "lucide-react";
import { getOnboardedViewer } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { relativeDayLabel, todayInZone } from "@/lib/time/zone";
import { localDate } from "@/lib/calendar/expand";
import { scheduleHealth, stalledDays } from "@/lib/goals/progress";
import { AREA_LABELS } from "@/lib/validation/planning";
import { pluralize } from "@/lib/utils";
import { EmptyState, Panel, SectionHeading, Skeleton } from "@/components/ui/misc";
import { DeleteButton } from "@/components/common/delete-button";
import { HealthBadge, ProgressBar, healthDetail, healthTone } from "@/components/common/progress-bar";
import { CaptureButton } from "@/components/home/capture-button";
import { GoalDialog } from "@/components/goals/goal-form";
import { HORIZON_LABELS, PROGRESS_MODES } from "@/lib/goals/labels";
import { CheckInForm, WeeklyActionForm } from "@/components/goals/goal-actions";
import { Milestones } from "@/components/projects/milestones";
import { StatusSelect } from "@/components/projects/status-select";
import { TASK_ROW_SELECT, TaskRow, type TaskRowData } from "@/components/tasks/task-row";
import { goalStats } from "@/server/queries/goals";
import { withSubtasks } from "@/server/queries/tasks";

export const metadata: Metadata = { title: "Goal" };

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function GoalPage({ params }: PageProps<"/goals/[id]">) {
  return (
    <div className="mx-auto flex max-w-[1080px] flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <Link href="/goals" className="inline-flex w-fit items-center gap-1.5 text-sm text-ink-3 hover:text-ink-1">
        <ArrowLeft className="size-4" /> Goals
      </Link>
      <Suspense fallback={<Skeleton className="h-[560px]" />}>
        <GoalDetail params={params} />
      </Suspense>
    </div>
  );
}

function formatNumber(n: number) {
  return new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(n);
}

async function GoalDetail({ params }: { params: PageProps<"/goals/[id]">["params"] }) {
  const { id } = await params;
  if (!uuid.test(id)) notFound();
  const viewer = await getOnboardedViewer();
  const tz = viewer.timeZone;
  const supabase = await createClient();
  const now = new Date();
  const today = todayInZone(tz, now);

  const { data: goal, error } = await supabase
    .from("goals")
    .select(
      "id, title, description, why, category, horizon, status, progress_mode, metric_unit, metric_start, metric_target, metric_current, manual_progress, parent_goal_id, start_date, target_date, completed_at, created_at, progress_updated_at",
    )
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`Couldn't load the goal: ${error.message}`);
  if (!goal) notFound();

  const recentDone = new Date(now.getTime() - 14 * 86_400_000).toISOString();
  const [milestonesRes, openRes, doneRes, projectsRes, habitsRes, childrenRes, checkinsRes, goalsRes] = await Promise.all([
    supabase.from("milestones").select("id, title, due_date, completed_at").eq("goal_id", id).order("position").order("created_at"),
    supabase
      .from("tasks")
      .select(TASK_ROW_SELECT)
      .eq("goal_id", id)
      .is("parent_task_id", null)
      .in("status", ["todo", "in_progress"])
      .order("due_date", { ascending: true, nullsFirst: false })
      .order("priority", { ascending: false })
      .limit(100),
    supabase
      .from("tasks")
      .select("id, title, completed_at")
      .eq("goal_id", id)
      .eq("status", "done")
      .gte("completed_at", recentDone)
      .order("completed_at", { ascending: false })
      .limit(10),
    supabase.from("projects").select("id, name, status, color").eq("goal_id", id).neq("status", "archived").order("position"),
    supabase.from("habits").select("id, name, cadence, target_count").eq("goal_id", id).is("archived_at", null).order("position"),
    supabase.from("goals").select("id, title, status").eq("parent_goal_id", id).order("created_at"),
    supabase.from("goal_checkins").select("id, value, progress, note, created_at").eq("goal_id", id).order("created_at", { ascending: false }).limit(20),
    supabase.from("goals").select("id, title, parent_goal_id").in("status", ["active", "paused"]).order("title"),
  ]);
  if (openRes.error) throw new Error(`Couldn't load the goal's tasks: ${openRes.error.message}`);
  const stats = (await goalStats(supabase, [goal])).get(goal.id)!;
  const openTasks = await withSubtasks(supabase, (openRes.data ?? []) as TaskRowData[]);

  const health = scheduleHealth(
    { start_date: goal.start_date, target_date: goal.target_date, created_on: localDate(Date.parse(goal.created_at), tz) },
    stats.value,
    today,
    goal.status === "completed",
  );
  const stalled = stalledDays(goal, now);
  const allGoals = goalsRes.data ?? [];
  const parent = goal.parent_goal_id ? allGoals.find((g) => g.id === goal.parent_goal_id) : null;
  // A goal can't sit under one of its own sub-goals, so those are left out of the parent list.
  const descendants = new Set<string>([goal.id]);
  for (let changed = true; changed; ) {
    changed = false;
    for (const g of allGoals) if (g.parent_goal_id && descendants.has(g.parent_goal_id) && !descendants.has(g.id)) {
      descendants.add(g.id);
      changed = true;
    }
  }
  const parentOptions = allGoals.filter((g) => !descendants.has(g.id)).map((g) => ({ id: g.id, title: g.title }));
  const modeLabel = PROGRESS_MODES.find((m) => m.value === goal.progress_mode)?.label ?? goal.progress_mode;
  const canCheckIn = goal.status === "active" || goal.status === "paused";

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="flex min-w-0 flex-col gap-6">
        <header className="flex flex-col gap-3">
          {parent && (
            <p className="text-[13px] text-ink-3">
              Part of{" "}
              <Link href={`/goals/${parent.id}`} className="text-ink-2 hover:text-ink-1">
                {parent.title}
              </Link>
            </p>
          )}
          <div className="flex flex-wrap items-start justify-between gap-3">
            <h2 className="font-wide min-w-0 text-2xl font-light tracking-tight sm:text-3xl">{goal.title}</h2>
            <div className="flex items-center gap-2">
              <StatusSelect kind="goal" id={goal.id} status={goal.status} />
              <GoalDialog goal={goal} parents={parentOptions} />
              <DeleteButton kind="goal" id={goal.id} title={goal.title} redirectTo="/goals" />
            </div>
          </div>
          {goal.why && <blockquote className="max-w-[70ch] border-l-2 border-brass/60 pl-3 text-sm italic leading-relaxed text-ink-2">{goal.why}</blockquote>}
          {goal.description && <p className="max-w-[70ch] whitespace-pre-line text-sm leading-relaxed text-ink-3">{goal.description}</p>}
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-ink-3">
            <span>{AREA_LABELS[goal.category as keyof typeof AREA_LABELS] ?? goal.category}</span>
            <span>{HORIZON_LABELS[goal.horizon] ?? goal.horizon}</span>
            <span>Measured by {modeLabel.toLowerCase()}</span>
          </div>
          {stalled !== null && (
            <p className="inline-flex items-center gap-1.5 text-[13px] text-brass">
              <AlertTriangle className="size-4" aria-hidden /> This goal hasn&apos;t moved for {stalled} days. Log a check-in or add one action for this week.
            </p>
          )}
        </header>

        <Panel className="flex flex-col gap-4 p-5" aria-labelledby="actions-heading">
          <SectionHeading
            id="actions-heading"
            title="Next actions"
            detail={pluralize(openTasks.length, "open task")}
            action={<CaptureButton kind="task" label="Add task" defaults={{ goal_id: goal.id }} />}
          />
          {canCheckIn && <WeeklyActionForm goalId={goal.id} />}
          {openTasks.length === 0 ? (
            <EmptyState title="No open tasks for this goal" body="What's one thing you could do this week that moves it forward? Add it above and it's due by the end of the week." className="py-2" />
          ) : (
            <ul className="divide-y divide-line border-y border-line">
              {openTasks.map((t) => (
                <TaskRow key={t.id} task={t} today={today} weekStartsOn={viewer.profile.week_starts_on} />
              ))}
            </ul>
          )}
          {(doneRes.data ?? []).length > 0 && (
            <div className="border-t border-line pt-3">
              <h3 className="mb-2 text-[13px] font-medium text-ink-3">Done in the last two weeks</h3>
              <ul className="flex flex-col gap-1.5">
                {(doneRes.data ?? []).map((t) => (
                  <li key={t.id} className="flex items-baseline justify-between gap-3 text-[13px]">
                    <Link href={`/tasks/${t.id}`} className="min-w-0 truncate text-ink-3 line-through hover:text-ink-1">
                      {t.title}
                    </Link>
                    {t.completed_at && <span className="shrink-0 text-[12px] text-ink-4">{relativeDayLabel(localDate(Date.parse(t.completed_at), tz), today)}</span>}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Panel>

        <Panel className="flex flex-col gap-3 p-5" aria-labelledby="milestones-heading">
          <SectionHeading id="milestones-heading" title="Milestones" detail={goal.progress_mode === "milestones" ? "These drive progress" : undefined} />
          <Milestones parent={{ goal_id: goal.id }} items={milestonesRes.data ?? []} today={today} />
        </Panel>

        {((projectsRes.data ?? []).length > 0 || (habitsRes.data ?? []).length > 0 || (childrenRes.data ?? []).length > 0) && (
          <Panel className="flex flex-col gap-4 p-5" aria-labelledby="linked-heading">
            <SectionHeading id="linked-heading" title="Linked" />
            {(childrenRes.data ?? []).length > 0 && (
              <div>
                <h3 className="mb-1.5 text-[13px] font-medium text-ink-3">Smaller goals</h3>
                <ul className="flex flex-col gap-1">
                  {(childrenRes.data ?? []).map((c) => (
                    <li key={c.id} className="flex justify-between gap-3 text-sm">
                      <Link href={`/goals/${c.id}`} className="truncate text-ink-2 hover:text-ink-1">
                        {c.title}
                      </Link>
                      <span className="text-[12px] capitalize text-ink-4">{c.status}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {(projectsRes.data ?? []).length > 0 && (
              <div>
                <h3 className="mb-1.5 text-[13px] font-medium text-ink-3">Projects</h3>
                <ul className="flex flex-col gap-1">
                  {(projectsRes.data ?? []).map((p) => (
                    <li key={p.id} className="flex items-center gap-2 text-sm">
                      <FolderKanban className="size-4 text-ink-4" aria-hidden />
                      <Link href={`/projects/${p.id}`} className="truncate text-ink-2 hover:text-ink-1">
                        {p.name}
                      </Link>
                      <span className="text-[12px] capitalize text-ink-4">{p.status}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {(habitsRes.data ?? []).length > 0 && (
              <div>
                <h3 className="mb-1.5 text-[13px] font-medium text-ink-3">Habits</h3>
                <ul className="flex flex-col gap-1">
                  {(habitsRes.data ?? []).map((h) => (
                    <li key={h.id} className="flex items-center gap-2 text-sm">
                      <Flame className="size-4 text-ink-4" aria-hidden />
                      <Link href="/habits" className="truncate text-ink-2 hover:text-ink-1">
                        {h.name}
                      </Link>
                      <span className="text-[12px] text-ink-4">
                        {h.target_count}× {h.cadence === "weekly" ? "a week" : "a day"}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </Panel>
        )}
      </div>

      <aside className="flex flex-col gap-6">
        <Panel className="flex flex-col gap-3 p-5" aria-labelledby="progress-heading">
          <div className="flex items-center justify-between gap-2">
            <h3 id="progress-heading" className="text-[15px] font-semibold text-ink-1">
              Progress
            </h3>
            {goal.status === "active" && <HealthBadge health={health} />}
          </div>
          <p className="font-numeric text-3xl font-light text-ink-1">{stats.value == null ? "—" : `${Math.round(stats.value * 100)}%`}</p>
          <ProgressBar value={stats.value} expected={health.expected} tone={healthTone(health)} label="Goal progress" />
          <p className="text-[12px] text-ink-3">{stats.basis}.</p>
          <dl className="grid grid-cols-2 gap-3 border-t border-line pt-3 text-[13px]">
            <div>
              <dt className="text-ink-4">Target</dt>
              <dd className="text-ink-2">{goal.target_date ? relativeDayLabel(goal.target_date, today) : "Not set"}</dd>
            </div>
            <div>
              <dt className="text-ink-4">Time left</dt>
              <dd className="text-ink-2">{healthDetail(health) ?? "—"}</dd>
            </div>
            <div className="col-span-2">
              <dt className="text-ink-4">Last moved</dt>
              <dd className="text-ink-2">{relativeDayLabel(localDate(Date.parse(goal.progress_updated_at), tz), today)}</dd>
            </div>
          </dl>
        </Panel>

        {canCheckIn && (
          <Panel className="flex flex-col gap-3 p-5" aria-labelledby="checkin-heading">
            <h3 id="checkin-heading" className="text-[15px] font-semibold text-ink-1">
              Check in
            </h3>
            <CheckInForm
              goalId={goal.id}
              mode={goal.progress_mode}
              unit={goal.metric_unit}
              current={goal.progress_mode === "metric" ? goal.metric_current : goal.progress_mode === "manual" ? goal.manual_progress : null}
            />
          </Panel>
        )}

        <Panel className="flex flex-col gap-3 p-5" aria-labelledby="checkins-heading">
          <h3 id="checkins-heading" className="text-[15px] font-semibold text-ink-1">
            Check-in history
          </h3>
          {(checkinsRes.data ?? []).length === 0 ? (
            <p className="text-[13px] text-ink-3">Your check-ins will be listed here.</p>
          ) : (
            <ol className="flex flex-col gap-3">
              {(checkinsRes.data ?? []).map((c) => (
                <li key={c.id} className="flex flex-col gap-0.5 text-[13px]">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="font-numeric text-ink-1">
                      {c.value != null ? `${formatNumber(c.value)}${goal.metric_unit ? ` ${goal.metric_unit}` : ""}` : c.progress != null ? `${c.progress}%` : "Note"}
                    </span>
                    <time dateTime={c.created_at} className="text-[12px] text-ink-4">
                      {relativeDayLabel(localDate(Date.parse(c.created_at), tz), today)}
                    </time>
                  </div>
                  {c.note && <p className="whitespace-pre-line text-ink-3">{c.note}</p>}
                </li>
              ))}
            </ol>
          )}
        </Panel>
      </aside>
    </div>
  );
}
