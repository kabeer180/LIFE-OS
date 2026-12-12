import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { getOnboardedViewer } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { addDays, todayInZone } from "@/lib/time/zone";
import { startOfWeek } from "@/lib/habits/stats";
import { formatDuration } from "@/lib/focus/engine";
import { stalledDays } from "@/lib/goals/progress";
import { pluralize } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Panel, SectionHeading, Skeleton } from "@/components/ui/misc";
import { PageHeader } from "@/components/common/page-header";
import { ReviewForm } from "@/components/review/review-form";
import { getWeekStats, type WeekStats } from "@/server/queries/review";

export const metadata: Metadata = { title: "Weekly review" };

export default function ReviewPage({ searchParams }: PageProps<"/review">) {
  return (
    <div className="mx-auto flex max-w-[1080px] flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <Suspense fallback={<Skeleton className="h-[560px]" />}>
        <Review searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

function fmt(date: string, opts: Intl.DateTimeFormatOptions) {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString(undefined, { ...opts, timeZone: "UTC" });
}

async function Review({ searchParams }: { searchParams: PageProps<"/review">["searchParams"] }) {
  const params = await searchParams;
  const viewer = await getOnboardedViewer();
  const now = new Date();
  const today = todayInZone(viewer.timeZone, now);
  const current = startOfWeek(today, viewer.profile.week_starts_on);
  const raw = typeof params.week === "string" && /^\d{4}-\d{2}-\d{2}$/.test(params.week) ? params.week : null;
  const week = raw && raw <= current && startOfWeek(raw, viewer.profile.week_starts_on) === raw ? raw : current;
  const supabase = await createClient();

  const [stats, reviewRes, pastRes, goalsRes, nextRes] = await Promise.all([
    getWeekStats(supabase, week, viewer.timeZone),
    supabase.from("weekly_reviews").select("went_well, to_improve, next_focus, completed_at, stats").eq("week_start", week).maybeSingle(),
    supabase.from("weekly_reviews").select("week_start, next_focus, completed_at").not("completed_at", "is", null).order("week_start", { ascending: false }).limit(8),
    supabase.from("goals").select("id, title, status, progress_updated_at").eq("status", "active").order("progress_updated_at").limit(20),
    supabase
      .from("tasks")
      .select("id", { count: "exact", head: true })
      .in("status", ["todo", "in_progress"])
      .gte("due_date", addDays(week, 7))
      .lt("due_date", addDays(week, 14)),
  ]);
  const review = reviewRes.data;
  const stalled = (goalsRes.data ?? []).map((g) => ({ ...g, days: stalledDays(g, now) })).filter((g) => g.days !== null);
  const isCurrent = week === current;
  const snapshot = review?.stats as WeekStats | undefined;

  const tiles: { label: string; value: string }[] = [
    { label: "Tasks completed", value: String(stats.tasks_completed) },
    { label: "Tasks added", value: String(stats.tasks_added) },
    { label: "Focus time", value: stats.focus_minutes ? formatDuration(stats.focus_minutes) : "None" },
    { label: "Habit check-ins", value: String(stats.habit_checkins) },
    { label: "Days planned", value: `${stats.days_planned} of 7` },
    { label: "Days closed", value: `${stats.days_shut_down} of 7` },
    { label: "Goal check-ins", value: String(stats.goal_checkins) },
    { label: "Milestones reached", value: String(stats.milestones_completed) },
  ];

  return (
    <>
      <PageHeader
        title="Weekly review"
        description="Look back at what happened, decide what to change, and set next week's focus. Every number below comes from your own records."
      />
      <div className="flex flex-wrap items-center gap-2">
        <Button asChild variant="ghost" size="icon-sm" aria-label="Previous week">
          <Link href={`/review?week=${addDays(week, -7)}`}>
            <ChevronLeft />
          </Link>
        </Button>
        {!isCurrent ? (
          <Button asChild variant="ghost" size="icon-sm" aria-label="Next week">
            <Link href={`/review?week=${addDays(week, 7)}`}>
              <ChevronRight />
            </Link>
          </Button>
        ) : (
          <span className="size-8" />
        )}
        <h3 className="text-[15px] font-semibold text-ink-1">
          {fmt(week, { day: "numeric", month: "short" })} – {fmt(addDays(week, 6), { day: "numeric", month: "short", year: "numeric" })}
        </h3>
        {isCurrent && <span className="text-[12px] text-ink-3">This week, so far</span>}
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex min-w-0 flex-col gap-6">
          <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-[var(--radius-panel)] border border-line bg-line sm:grid-cols-4">
            {tiles.map((t) => (
              <div key={t.label} className="flex flex-col gap-1 bg-surface-1 p-4">
                <dt className="text-[12px] text-ink-3">{t.label}</dt>
                <dd className="font-numeric text-xl text-ink-1">{t.value}</dd>
              </div>
            ))}
          </dl>
          {snapshot && review?.completed_at && snapshot.tasks_completed !== stats.tasks_completed && (
            <p className="-mt-3 text-[12px] text-ink-4">
              When you saved this review you had completed {pluralize(snapshot.tasks_completed, "task")} this week; the tiles show the numbers now.
            </p>
          )}
          <Panel className="p-5">
            <SectionHeading title="Reflection" detail={review?.completed_at ? "Saved" : undefined} className="mb-4" />
            <ReviewForm
              key={week}
              weekStart={week}
              initial={{
                went_well: review?.went_well ?? null,
                to_improve: review?.to_improve ?? null,
                next_focus: review?.next_focus ?? null,
                completed_at: review?.completed_at ?? null,
              }}
            />
          </Panel>
        </div>
        <aside className="flex flex-col gap-4">
          {stats.by_project.length > 0 && (
            <Panel className="p-4">
              <SectionHeading title="Where the work went" className="mb-3" />
              <ul className="flex flex-col gap-2">
                {stats.by_project.map((p) => (
                  <li key={p.name} className="flex flex-col gap-1">
                    <div className="flex justify-between text-[13px]">
                      <span className="truncate text-ink-2">{p.name}</span>
                      <span className="font-numeric text-ink-3">{p.count}</span>
                    </div>
                    <div className="h-1 overflow-hidden rounded-full bg-surface-3" aria-hidden>
                      <div className="h-full bg-brass" style={{ width: `${(p.count / stats.tasks_completed) * 100}%` }} />
                    </div>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
          <Panel className="p-4">
            <SectionHeading title="Needs attention" className="mb-2" />
            <ul className="flex flex-col gap-1.5 text-[13px]">
              {stalled.length === 0 && <li className="text-ink-3">No active goal has gone two weeks without progress.</li>}
              {stalled.map((g) => (
                <li key={g.id}>
                  <Link href={`/goals/${g.id}`} className="text-ink-2 hover:text-ink-1">
                    {g.title}
                  </Link>
                  <span className="text-ink-4"> has not moved in {g.days} days</span>
                </li>
              ))}
              {isCurrent && (nextRes.count ?? 0) > 0 && (
                <li className="text-ink-3">
                  <Link href="/tasks" className="text-ink-2 hover:text-ink-1">
                    {pluralize(nextRes.count ?? 0, "task")}
                  </Link>{" "}
                  due next week.
                </li>
              )}
            </ul>
          </Panel>
          {(pastRes.data ?? []).length > 0 && (
            <Panel className="p-4">
              <SectionHeading title="Past reviews" className="mb-2" />
              <ul className="flex flex-col gap-2">
                {(pastRes.data ?? []).map((r) => (
                  <li key={r.week_start} className="text-[13px]">
                    <Link href={`/review?week=${r.week_start}`} className="text-ink-2 hover:text-ink-1">
                      Week of {fmt(r.week_start, { day: "numeric", month: "short" })}
                    </Link>
                    {r.next_focus && <p className="line-clamp-2 text-ink-4">Focus: {r.next_focus}</p>}
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </aside>
      </div>
    </>
  );
}
