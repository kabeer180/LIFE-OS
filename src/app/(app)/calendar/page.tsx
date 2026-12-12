import { Suspense } from "react";
import type { Metadata } from "next";
import { getOnboardedViewer } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { addDays, dayBoundsUtc, daysBetween, minutesOfDayInZone, timeToMinutes, todayInZone } from "@/lib/time/zone";
import { findConflicts, localDate } from "@/lib/calendar/expand";
import { startOfWeek } from "@/lib/habits/stats";
import { Skeleton } from "@/components/ui/misc";
import { PageHeader } from "@/components/common/page-header";
import { CaptureButton } from "@/components/home/capture-button";
import { CalendarView, type CalendarItem, type CalendarView as View, type DeadlineItem } from "@/components/calendar/calendar-view";
import { loadOccurrences } from "@/server/queries/calendar";

export const metadata: Metadata = { title: "Calendar" };

export default function CalendarPage({ searchParams }: PageProps<"/calendar">) {
  return (
    <div className="mx-auto flex max-w-[1200px] flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <PageHeader
        title="Calendar"
        description="Classes, exams, focus blocks and task deadlines. Click an event to edit it; repeating events ask which dates to change."
        actions={<CaptureButton kind="event" label="New event" variant="primary" size="md" />}
      />
      <Suspense fallback={<Skeleton className="h-[560px]" />}>
        <CalendarData searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

const VIEWS: View[] = ["agenda", "day", "week", "month"];

function one(v: string | string[] | undefined) {
  return Array.isArray(v) ? v[0] : v;
}

function validDate(v: string | undefined) {
  if (!v || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
  const d = new Date(`${v}T00:00:00Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v ? null : v;
}

async function CalendarData({ searchParams }: { searchParams: PageProps<"/calendar">["searchParams"] }) {
  const params = await searchParams;
  const viewer = await getOnboardedViewer();
  const tz = viewer.timeZone;
  const today = todayInZone(tz);
  const viewParam = one(params.view) as View | undefined;
  const view: View = viewParam && VIEWS.includes(viewParam) ? viewParam : "agenda";
  const date = validDate(one(params.date)) ?? today;
  const weekStartsOn = viewer.profile.week_starts_on;

  let rangeStart: string;
  let rangeDays: number;
  if (view === "day") {
    rangeStart = date;
    rangeDays = 1;
  } else if (view === "week") {
    rangeStart = startOfWeek(date, weekStartsOn);
    rangeDays = 7;
  } else if (view === "month") {
    const first = `${date.slice(0, 8)}01`;
    rangeStart = startOfWeek(first, weekStartsOn);
    rangeDays = 42;
  } else {
    rangeStart = date;
    rangeDays = 14;
  }
  const rangeEnd = addDays(rangeStart, rangeDays);
  const from = dayBoundsUtc(rangeStart, tz).start;
  const to = dayBoundsUtc(rangeEnd, tz).start;

  const supabase = await createClient();
  const [occurrences, tasksRes] = await Promise.all([
    loadOccurrences(supabase, from, to, tz),
    supabase
      .from("tasks")
      .select("id, title, due_date, due_time, priority, status")
      .in("status", ["todo", "in_progress"])
      .gte("due_date", rangeStart)
      .lt("due_date", rangeEnd)
      .order("due_time", { ascending: true, nullsFirst: true })
      .limit(500),
  ]);
  if (tasksRes.error) throw new Error(`Couldn't load task deadlines: ${tasksRes.error.message}`);

  const conflicts = findConflicts(occurrences);
  const oneOffIds = Array.from(new Set(occurrences.filter((o) => !o.recurring).map((o) => o.id))).slice(0, 300);
  const offsets = new Map<string, number>();
  if (oneOffIds.length) {
    const { data: reminders } = await supabase
      .from("reminders")
      .select("entity_id, offset_minutes, created_at")
      .eq("entity_type", "event")
      .in("entity_id", oneOffIds)
      .is("dismissed_at", null)
      .order("created_at", { ascending: true });
    for (const r of reminders ?? []) if (r.entity_id && r.offset_minutes != null) offsets.set(r.entity_id, r.offset_minutes);
  }
  const items: CalendarItem[] = occurrences.map((o) => {
    const startDate = o.start < from.getTime() ? rangeStart : localDate(o.start, tz);
    const lastDate = localDate(Math.max(o.start, o.end - 1), tz);
    const span = Math.max(1, Math.min(rangeDays, daysBetween(startDate, lastDate) + 1));
    const days = Array.from({ length: span }, (_, i) => addDays(startDate, i)).filter((d) => d >= rangeStart && d < rangeEnd);
    const sameDay = localDate(o.start, tz) === localDate(Math.max(o.start, o.end - 1), tz);
    return {
      key: o.key,
      id: o.id,
      title: o.title,
      category: o.category,
      location: o.location,
      description: o.description,
      allDay: o.all_day,
      recurring: o.recurring,
      rule: o.recurrence_rule,
      taskId: o.task_id,
      date: o.date,
      days,
      start: o.start,
      end: o.end,
      startMin: o.start < from.getTime() ? 0 : minutesOfDayInZone(new Date(o.start), tz),
      endMin: sameDay ? minutesOfDayInZone(new Date(o.end), tz) || 24 * 60 : 24 * 60,
      conflict: conflicts.has(o.key),
      remindOffset: o.recurring ? null : (offsets.get(o.id) ?? null),
    };
  });

  const deadlines: DeadlineItem[] = (tasksRes.data ?? []).map((t) => ({
    id: t.id,
    title: t.title,
    date: t.due_date!,
    time: t.due_time?.slice(0, 5) ?? null,
    priority: t.priority,
  }));

  const dayStartMin = timeToMinutes(viewer.profile.day_starts_at);
  const dayEndMin = timeToMinutes(viewer.profile.day_ends_at);
  const timed = items.filter((i) => !i.allDay);
  const gridStart = Math.max(0, Math.floor(Math.min(dayStartMin, ...timed.map((i) => i.startMin)) / 60) * 60);
  const gridEnd = Math.min(24 * 60, Math.ceil(Math.max(dayEndMin, ...timed.map((i) => i.endMin)) / 60) * 60);

  return (
    <CalendarView
      view={view}
      date={date}
      today={today}
      timeZone={tz}
      rangeStart={rangeStart}
      rangeDays={rangeDays}
      items={items}
      deadlines={deadlines}
      gridStart={gridStart}
      gridEnd={Math.max(gridEnd, gridStart + 60)}
      nowIso={new Date().toISOString()}
    />
  );
}
