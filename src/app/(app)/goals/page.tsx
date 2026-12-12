import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { getOnboardedViewer } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { relativeDayLabel, todayInZone } from "@/lib/time/zone";
import { localDate } from "@/lib/calendar/expand";
import { scheduleHealth, stalledDays } from "@/lib/goals/progress";
import { AREA_LABELS } from "@/lib/validation/planning";
import { cn, pluralize } from "@/lib/utils";
import { EmptyState, Panel, Skeleton } from "@/components/ui/misc";
import { PageHeader } from "@/components/common/page-header";
import { HealthBadge, ProgressBar, healthTone } from "@/components/common/progress-bar";
import { GoalDialog } from "@/components/goals/goal-form";
import { HORIZON_LABELS } from "@/lib/goals/labels";
import { goalStats } from "@/server/queries/goals";

export const metadata: Metadata = { title: "Goals" };

export default function GoalsPage({ searchParams }: PageProps<"/goals">) {
  return (
    <div className="mx-auto flex max-w-[1080px] flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <Suspense fallback={<Skeleton className="h-[480px]" />}>
        <Goals searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

const GOAL_SELECT =
  "id, title, why, category, horizon, status, progress_mode, metric_unit, metric_start, metric_target, metric_current, manual_progress, parent_goal_id, start_date, target_date, created_at, progress_updated_at";

async function Goals({ searchParams }: { searchParams: PageProps<"/goals">["searchParams"] }) {
  const params = await searchParams;
  const showClosed = params.show === "closed";
  const viewer = await getOnboardedViewer();
  const supabase = await createClient();
  const now = new Date();
  const today = todayInZone(viewer.timeZone, now);

  const { data, error } = await supabase.from("goals").select(GOAL_SELECT).order("target_date", { ascending: true, nullsFirst: false }).order("created_at");
  if (error) throw new Error(`Couldn't load goals: ${error.message}`);
  const goals = data ?? [];
  const stats = await goalStats(supabase, goals);
  const titles = new Map(goals.map((g) => [g.id, g.title]));
  const parents = goals.filter((g) => g.status === "active" || g.status === "paused").map((g) => ({ id: g.id, title: g.title }));

  const active = goals.filter((g) => g.status === "active");
  const paused = goals.filter((g) => g.status === "paused");
  const closed = goals.filter((g) => g.status === "completed" || g.status === "abandoned");
  const stalledCount = active.filter((g) => stalledDays(g, now) !== null).length;

  const card = (g: (typeof goals)[number]) => {
    const s = stats.get(g.id)!;
    const health = scheduleHealth(
      { start_date: g.start_date, target_date: g.target_date, created_on: localDate(Date.parse(g.created_at), viewer.timeZone) },
      s.value,
      today,
      g.status === "completed",
    );
    const stalled = stalledDays(g, now);
    return (
      <li key={g.id}>
        <Panel className={cn("flex h-full flex-col gap-3 p-4", g.status !== "active" && "opacity-80")}>
          <div className="flex items-start justify-between gap-3">
            <Link href={`/goals/${g.id}`} className="min-w-0 text-[15px] font-semibold leading-snug text-ink-1 hover:underline">
              {g.title}
            </Link>
            {g.status === "active" ? <HealthBadge health={health} /> : <span className="text-[12px] capitalize text-ink-3">{g.status}</span>}
          </div>
          {g.why && <p className="line-clamp-2 text-[13px] italic leading-relaxed text-ink-3">{g.why}</p>}
          {stalled !== null && (
            <p className="inline-flex items-center gap-1.5 text-[12px] text-brass">
              <AlertTriangle className="size-3.5" aria-hidden /> No progress for {stalled} days
            </p>
          )}
          <div className="mt-auto flex flex-col gap-2">
            <ProgressBar value={s.value} expected={health.expected} tone={healthTone(health)} label={`${g.title} progress`} />
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-ink-3">
              <span className="font-numeric text-ink-2">{s.value == null ? "—" : `${Math.round(s.value * 100)}%`}</span>
              <span>{s.basis}</span>
              {g.target_date && <span className={cn(health.status === "overdue" && "text-signal")}>Target {relativeDayLabel(g.target_date, today).toLowerCase()}</span>}
            </div>
            <div className="flex flex-wrap gap-x-3 text-[12px] text-ink-4">
              <span>{AREA_LABELS[g.category as keyof typeof AREA_LABELS] ?? g.category}</span>
              <span>{HORIZON_LABELS[g.horizon] ?? g.horizon}</span>
              {g.parent_goal_id && titles.get(g.parent_goal_id) && <span className="truncate">Part of {titles.get(g.parent_goal_id)}</span>}
            </div>
          </div>
        </Panel>
      </li>
    );
  };

  const section = (key: string, title: string, items: typeof goals) =>
    items.length > 0 && (
      <section aria-labelledby={`goals-${key}`} className="flex flex-col gap-3">
        <h2 id={`goals-${key}`} className="text-[13px] font-medium text-ink-3">
          {title} <span className="font-numeric text-ink-4">{items.length}</span>
        </h2>
        <ul className="grid gap-3 md:grid-cols-2">{items.map(card)}</ul>
      </section>
    );

  return (
    <>
      <PageHeader
        title="Goals"
        description="Outcomes you're working toward. Link tasks, projects and habits to a goal, check in on it, and LifeOS flags any active goal that hasn't moved for two weeks."
        actions={<GoalDialog parents={parents} />}
      />
      {goals.length === 0 ? (
        <Panel className="px-5">
          <EmptyState
            title="No goals yet"
            body="Start with one or two outcomes that matter this year. Choose how to measure each: milestones, linked tasks, a number, or your own estimate."
          />
        </Panel>
      ) : (
        <>
          {stalledCount > 0 && (
            <p className="text-[13px] text-brass">
              {pluralize(stalledCount, "active goal")} {stalledCount === 1 ? "hasn't" : "haven't"} moved in two weeks or more. A check-in or one small action this week will restart it.
            </p>
          )}
          {section("active", "Active", active)}
          {section("paused", "Paused", paused)}
          {showClosed && section("closed", "Completed and abandoned", closed)}
          {active.length === 0 && paused.length === 0 && !showClosed && (
            <Panel className="px-5">
              <EmptyState title="No open goals" body="Everything here is completed or abandoned. Set a new goal when you're ready." />
            </Panel>
          )}
          {closed.length > 0 && (
            <Link href={showClosed ? "/goals" : "/goals?show=closed"} className="w-fit text-[13px] text-ink-3 hover:text-ink-1">
              {showClosed ? "Hide completed and abandoned goals" : `Show ${pluralize(closed.length, "completed or abandoned goal")}`}
            </Link>
          )}
        </>
      )}
    </>
  );
}
