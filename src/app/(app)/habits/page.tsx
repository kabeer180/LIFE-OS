import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { getOnboardedViewer } from "@/lib/auth/session";
import { createClient, type SupabaseServerClient } from "@/lib/supabase/server";
import { addDays, todayInZone } from "@/lib/time/zone";
import { localDate } from "@/lib/calendar/expand";
import {
  bestStreak,
  completionRate,
  currentStreak,
  dayStatus,
  heatmap,
  indexLogs,
  startOfWeek,
  weekTotal,
  type HabitDef,
  type HabitLog,
} from "@/lib/habits/stats";
import { pluralize } from "@/lib/utils";
import { EmptyState, Panel, Skeleton } from "@/components/ui/misc";
import { PageHeader } from "@/components/common/page-header";
import { NewHabitButton } from "@/components/habits/habit-form";
import { HabitCard, type HabitCardData } from "@/components/habits/habit-card";

export const metadata: Metadata = { title: "Habits" };

export default function HabitsPage({ searchParams }: PageProps<"/habits">) {
  return (
    <div className="mx-auto flex max-w-[1080px] flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <Suspense fallback={<Skeleton className="h-[480px]" />}>
        <Habits searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

/** Streaks look back up to ten years; logs are read in pages of 1,000. */
async function loadLogs(supabase: SupabaseServerClient, habitId: string, since: string): Promise<HabitLog[]> {
  const rows: HabitLog[] = [];
  for (let page = 0; page < 4; page++) {
    const { data, error } = await supabase
      .from("habit_logs")
      .select("log_date, count, kind")
      .eq("habit_id", habitId)
      .gte("log_date", since)
      .order("log_date", { ascending: false })
      .range(page * 1000, page * 1000 + 999);
    if (error) throw new Error(`Couldn't load habit history: ${error.message}`);
    rows.push(...data);
    if (data.length < 1000) break;
  }
  return rows;
}

function dayLabel(date: string) {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
}

async function Habits({ searchParams }: { searchParams: PageProps<"/habits">["searchParams"] }) {
  const params = await searchParams;
  const showArchived = params.show === "archived";
  const viewer = await getOnboardedViewer();
  const tz = viewer.timeZone;
  const weekStartsOn = viewer.profile.week_starts_on;
  const supabase = await createClient();
  const today = todayInZone(tz);

  const [habitsRes, goalsRes] = await Promise.all([
    supabase
      .from("habits")
      .select("id, name, description, cadence, target_count, weekdays, goal_id, color, reminder_time, archived_at, created_at, goal:goals(id, title)")
      .order("position")
      .order("created_at"),
    supabase.from("goals").select("id, title").in("status", ["active", "paused"]).order("title"),
  ]);
  if (habitsRes.error) throw new Error(`Couldn't load habits: ${habitsRes.error.message}`);
  const all = habitsRes.data ?? [];
  const archivedCount = all.filter((h) => h.archived_at).length;
  const visible = all.filter((h) => (showArchived ? h.archived_at : !h.archived_at));
  const since = addDays(today, -3660);

  const cards: HabitCardData[] = await Promise.all(
    visible.map(async (h) => {
      const def: HabitDef = { cadence: h.cadence, target_count: h.target_count, weekdays: h.weekdays, created_on: localDate(Date.parse(h.created_at), tz) };
      const logs = indexLogs(await loadLogs(supabase, h.id, since));
      const recent = Array.from({ length: 7 }, (_, i) => {
        const date = addDays(today, i - 6);
        const log = logs.get(date);
        return { date, status: dayStatus(def, logs, date, today), count: log?.kind === "done" ? log.count : 0, label: i === 6 ? "Today" : dayLabel(date) };
      });
      return {
        id: h.id,
        name: h.name,
        description: h.description,
        cadence: h.cadence,
        target_count: h.target_count,
        weekdays: h.weekdays,
        goal_id: h.goal_id,
        color: h.color,
        reminder_time: h.reminder_time,
        archived: !!h.archived_at,
        goal: h.goal as { id: string; title: string } | null,
        streak: currentStreak(def, logs, today, weekStartsOn),
        best: bestStreak(def, logs, today, weekStartsOn),
        rate: completionRate(def, logs, today, 30, weekStartsOn),
        recent,
        weekTotal: weekTotal(logs, startOfWeek(today, weekStartsOn), today).total,
        heat: heatmap(def, logs, today, 26, weekStartsOn),
      };
    }),
  );

  const active = cards.filter((c) => !c.archived);
  const dueToday = active.filter((c) => c.cadence === "daily" && c.recent[6].status !== "rest");
  const doneToday = dueToday.filter((c) => c.recent[6].status === "done" || c.recent[6].status === "skipped").length;

  return (
    <>
      <PageHeader
        title={showArchived ? "Archived habits" : "Habits"}
        description={
          showArchived
            ? "Archived habits keep their history and send no reminders. Restore one from its menu, or delete it for good."
            : "Small things done often. Rest days keep your streak, days a habit isn't scheduled don't count against it, and you can correct the last 60 days."
        }
        actions={!showArchived && <NewHabitButton goals={goalsRes.data ?? []} weekStartsOn={weekStartsOn} />}
      />

      {!showArchived && dueToday.length > 0 && (
        <p className="text-sm text-ink-2">
          <span className="font-numeric text-ink-1">
            {doneToday} of {dueToday.length}
          </span>{" "}
          daily {dueToday.length === 1 ? "habit" : "habits"} handled today.
        </p>
      )}

      {cards.length === 0 ? (
        <Panel className="px-5">
          {showArchived ? (
            <EmptyState title="No archived habits" body="Habits you archive appear here." />
          ) : (
            <EmptyState
              title="No habits yet"
              body="Pick one small thing you want to do most days, like reading, a walk, or practising a language. Start small enough that a bad day can't stop you."
            />
          )}
        </Panel>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {cards.map((c) => (
            <li key={c.id}>
              <HabitCard habit={c} today={today} goals={goalsRes.data ?? []} weekStartsOn={weekStartsOn} />
            </li>
          ))}
        </ul>
      )}

      {(archivedCount > 0 || showArchived) && (
        <Link href={showArchived ? "/habits" : "/habits?show=archived"} className="w-fit text-[13px] text-ink-3 hover:text-ink-1">
          {showArchived ? "Back to active habits" : `Show ${pluralize(archivedCount, "archived habit")}`}
        </Link>
      )}
    </>
  );
}
