import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { Viewer } from "@/lib/auth/session";
import {
  addDays,
  dayBoundsUtc,
  daysBetween,
  getZonedParts,
  minutesOfDayInZone,
  timeToMinutes,
  todayInZone,
} from "@/lib/time/zone";
import { recommendFocus, type FocusRecommendation, type FocusTask } from "@/lib/focus/engine";

/** Compare timestamps as instants: Postgres and JavaScript format ISO strings differently. */
const ms = (iso: string) => Date.parse(iso);

export type HomeTask = FocusTask & { project_name: string | null };

export type RibbonEvent = {
  id: string;
  title: string;
  category: string;
  startMin: number;
  endMin: number;
  label: string;
};

export type HomeData = {
  today: string;
  nowIso: string;
  nowMinutes: number;
  dayStartMin: number;
  dayEndMin: number;
  openTasks: HomeTask[];
  priorities: HomeTask[];
  overdueCount: number;
  dueTodayCount: number;
  completedToday: { id: string; title: string; completed_at: string }[];
  completion: { done: number; total: number };
  focus: FocusRecommendation;
  ribbon: {
    events: RibbonEvent[];
    allDay: { id: string; title: string }[];
    deadlines: { id: string; title: string; minute: number }[];
    tracked: { id: string; startMin: number; endMin: number; running: boolean }[];
  };
  upcoming: UpcomingItem[];
  goals: { id: string; title: string; category: string; target_date: string | null; progress: number | null }[];
  projects: { id: string; name: string; target_date: string | null; done: number; total: number }[];
  habits: { id: string; name: string; target_count: number; doneToday: boolean; dueToday: boolean }[];
  notes: { id: string; title: string; kind: string; updated_at: string; tags: string[] }[];
  runningTimer: { id: string; started_at: string; task_id: string | null; task_title: string | null } | null;
  trackedMinutesToday: number;
  nextEvent: { title: string; startsInMin: number } | null;
};

export type UpcomingItem =
  | { kind: "task"; id: string; title: string; date: string; time: string | null; priority: number }
  | { kind: "event"; id: string; title: string; date: string; time: string | null; category: string; allDay: boolean };

const clampDay = (m: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, m));

function localDateOf(iso: string, tz: string) {
  const p = getZonedParts(new Date(iso), tz);
  return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
}

function localTimeOf(iso: string, tz: string) {
  const p = getZonedParts(new Date(iso), tz);
  return `${String(p.hour).padStart(2, "0")}:${String(p.minute).padStart(2, "0")}`;
}

export async function getHomeData(viewer: Viewer): Promise<HomeData> {
  const tz = viewer.timeZone;
  const now = new Date();
  const today = todayInZone(tz, now);
  const nowMinutes = minutesOfDayInZone(now, tz);
  const { start: dayStart, end: dayEnd } = dayBoundsUtc(today, tz);
  const horizonEnd = dayBoundsUtc(addDays(today, 7), tz).end;
  const supabase = await createClient();

  const [openRes, doneRes, eventsRes, goalsRes, projectsRes, habitsRes, notesRes, timeRes] = await Promise.all([
    supabase
      .from("tasks")
      .select("id, title, status, priority, due_date, due_time, scheduled_date, estimate_minutes, goal_id, project:projects(name)")
      .in("status", ["todo", "in_progress"])
      .is("parent_task_id", null)
      .order("due_date", { ascending: true, nullsFirst: false })
      .limit(300),
    supabase
      .from("tasks")
      .select("id, title, completed_at")
      .eq("status", "done")
      .gte("completed_at", dayStart.toISOString())
      .lt("completed_at", dayEnd.toISOString())
      .order("completed_at", { ascending: false }),
    supabase
      .from("calendar_events")
      .select("id, title, category, starts_at, ends_at, all_day")
      .lt("starts_at", horizonEnd.toISOString())
      .gt("ends_at", dayStart.toISOString())
      .order("starts_at", { ascending: true })
      .limit(100),
    supabase
      .from("goals")
      .select("id, title, category, target_date, progress_mode, metric_start, metric_target, metric_current, manual_progress, milestones(completed_at)")
      .eq("status", "active")
      .order("target_date", { ascending: true, nullsFirst: false })
      .limit(6),
    supabase
      .from("projects")
      .select("id, name, target_date, tasks(status)")
      .in("status", ["planning", "active"])
      .order("position", { ascending: true })
      .limit(6),
    supabase
      .from("habits")
      .select("id, name, cadence, target_count, weekdays, habit_logs(log_date, count)")
      .is("archived_at", null)
      .eq("habit_logs.log_date", today)
      .order("position", { ascending: true }),
    supabase
      .from("notes")
      .select("id, title, kind, updated_at, tags")
      .is("archived_at", null)
      .order("updated_at", { ascending: false })
      .limit(5),
    supabase
      .from("time_entries")
      .select("id, started_at, ended_at, task_id, task:tasks(title)")
      .or(`ended_at.is.null,ended_at.gt.${dayStart.toISOString()}`)
      .lt("started_at", dayEnd.toISOString())
      .order("started_at", { ascending: true }),
  ]);

  const firstError = [openRes, doneRes, eventsRes, goalsRes, projectsRes, habitsRes, notesRes, timeRes].find((r) => r.error)?.error;
  if (firstError) throw new Error(`Couldn't load your dashboard: ${firstError.message}`);

  const openTasks: HomeTask[] = (openRes.data ?? []).map((t) => ({
    id: t.id,
    title: t.title,
    status: t.status,
    priority: t.priority,
    due_date: t.due_date,
    due_time: t.due_time,
    scheduled_date: t.scheduled_date,
    estimate_minutes: t.estimate_minutes,
    goal_id: t.goal_id,
    project_name: (t.project as { name: string } | null)?.name ?? null,
  }));

  const isToday = (t: HomeTask) =>
    (t.due_date !== null && daysBetween(today, t.due_date) <= 0) ||
    (t.scheduled_date !== null && daysBetween(today, t.scheduled_date) <= 0);
  const overdueCount = openTasks.filter((t) => t.due_date !== null && t.due_date < today).length;
  const dueTodayCount = openTasks.filter((t) => t.due_date === today).length;

  const completedToday = (doneRes.data ?? []).filter((t): t is { id: string; title: string; completed_at: string } => !!t.completed_at);

  // Day window from the profile (e.g. 07:00–23:00), widened if events fall outside it.
  let dayStartMin = timeToMinutes(viewer.profile.day_starts_at);
  let dayEndMin = timeToMinutes(viewer.profile.day_ends_at);

  const events = eventsRes.data ?? [];
  const todaysTimed = events.filter((e) => !e.all_day && ms(e.starts_at) < dayEnd.getTime());
  const ribbonEvents: RibbonEvent[] = todaysTimed.map((e) => {
    const startMin = ms(e.starts_at) < dayStart.getTime() ? 0 : minutesOfDayInZone(new Date(e.starts_at), tz);
    const endMin = ms(e.ends_at) >= dayEnd.getTime() ? 24 * 60 : minutesOfDayInZone(new Date(e.ends_at), tz);
    return { id: e.id, title: e.title, category: e.category, startMin, endMin, label: `${localTimeOf(e.starts_at, tz)}–${localTimeOf(e.ends_at, tz)}` };
  });
  for (const e of ribbonEvents) {
    dayStartMin = Math.min(dayStartMin, Math.floor(e.startMin / 60) * 60);
    dayEndMin = Math.max(dayEndMin, Math.ceil(e.endMin / 60) * 60);
  }
  dayStartMin = Math.min(dayStartMin, Math.floor(nowMinutes / 60) * 60);
  dayEndMin = Math.max(dayEndMin, Math.ceil((nowMinutes + 1) / 60) * 60);

  const allDay = events
    .filter((e) => e.all_day && ms(e.starts_at) < dayEnd.getTime())
    .map((e) => ({ id: e.id, title: e.title }));

  const deadlines = openTasks
    .filter((t) => t.due_date === today && t.due_time)
    .map((t) => ({ id: t.id, title: t.title, minute: timeToMinutes(t.due_time!) }));

  const timeEntries = timeRes.data ?? [];
  const tracked = timeEntries.map((te) => {
    const running = te.ended_at === null;
    const startMin = ms(te.started_at) < dayStart.getTime() ? 0 : minutesOfDayInZone(new Date(te.started_at), tz);
    const endMin = running ? nowMinutes : ms(te.ended_at!) >= dayEnd.getTime() ? 24 * 60 : minutesOfDayInZone(new Date(te.ended_at!), tz);
    return { id: te.id, startMin: clampDay(startMin, 0, 1440), endMin: clampDay(Math.max(endMin, startMin + 1), 0, 1440), running };
  });
  const trackedMinutesToday = tracked.reduce((s, t) => s + (t.endMin - t.startMin), 0);
  const runningEntry = timeEntries.find((te) => te.ended_at === null) ?? null;

  // Time available before the next commitment today (or the end of the day).
  const upcomingToday = ribbonEvents.filter((e) => e.startMin > nowMinutes).sort((a, b) => a.startMin - b.startMin);
  const nextEvent = upcomingToday[0] ?? null;
  const availableMinutes = Math.max(0, (nextEvent ? nextEvent.startMin : Math.max(dayEndMin, nowMinutes)) - nowMinutes);

  const goalsRaw = goalsRes.data ?? [];
  const focus = recommendFocus(openTasks, {
    today,
    nowMinutes,
    availableMinutes,
    nextEventTitle: nextEvent?.title ?? null,
    activeGoalIds: new Set(goalsRaw.map((g) => g.id)),
  });

  const priorities = openTasks
    .filter(isToday)
    .sort((a, b) => b.priority - a.priority || (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999"))
    .slice(0, 8);

  const upcoming: UpcomingItem[] = [
    ...openTasks
      .filter((t) => t.due_date && t.due_date > today && daysBetween(today, t.due_date) <= 7)
      .map((t) => ({ kind: "task" as const, id: t.id, title: t.title, date: t.due_date!, time: t.due_time?.slice(0, 5) ?? null, priority: t.priority })),
    ...events
      .filter((e) => ms(e.starts_at) >= dayEnd.getTime() || (ms(e.starts_at) >= now.getTime() && !e.all_day))
      .map((e) => ({
        kind: "event" as const,
        id: e.id,
        title: e.title,
        date: localDateOf(e.starts_at, tz),
        time: e.all_day ? null : localTimeOf(e.starts_at, tz),
        category: e.category,
        allDay: e.all_day,
      })),
  ]
    .sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? "00:00").localeCompare(b.time ?? "00:00"))
    .slice(0, 8);

  const goals = goalsRaw.map((g) => {
    let progress: number | null = null;
    if (g.progress_mode === "manual" && g.manual_progress != null) progress = g.manual_progress / 100;
    if (g.progress_mode === "metric" && g.metric_target != null && g.metric_current != null) {
      const start = g.metric_start ?? 0;
      const span = g.metric_target - start;
      progress = span === 0 ? 1 : (g.metric_current - start) / span;
    }
    if (g.progress_mode === "milestones" && g.milestones.length > 0) {
      progress = g.milestones.filter((m) => m.completed_at).length / g.milestones.length;
    }
    return {
      id: g.id,
      title: g.title,
      category: g.category,
      target_date: g.target_date,
      progress: progress === null ? null : Math.max(0, Math.min(1, progress)),
    };
  });

  const projects = (projectsRes.data ?? []).map((p) => {
    const live = p.tasks.filter((t) => t.status !== "cancelled");
    return { id: p.id, name: p.name, target_date: p.target_date, done: live.filter((t) => t.status === "done").length, total: live.length };
  });

  const weekday = getZonedParts(now, tz).weekday;
  const habits = (habitsRes.data ?? []).map((h) => {
    const log = h.habit_logs.find((l) => l.log_date === today);
    const dueToday = h.cadence === "weekly" || h.weekdays.length === 0 || h.weekdays.includes(weekday);
    return { id: h.id, name: h.name, target_count: h.target_count, doneToday: !!log && log.count >= h.target_count, dueToday };
  });

  const completionPool = openTasks.filter(isToday).length + completedToday.length;

  return {
    today,
    nowIso: now.toISOString(),
    nowMinutes,
    dayStartMin,
    dayEndMin,
    openTasks,
    priorities,
    overdueCount,
    dueTodayCount,
    completedToday,
    completion: { done: completedToday.length, total: completionPool },
    focus,
    ribbon: { events: ribbonEvents, allDay, deadlines, tracked },
    upcoming,
    goals,
    projects,
    habits,
    notes: notesRes.data ?? [],
    runningTimer: runningEntry
      ? {
          id: runningEntry.id,
          started_at: runningEntry.started_at,
          task_id: runningEntry.task_id,
          task_title: (runningEntry.task as { title: string } | null)?.title ?? null,
        }
      : null,
    trackedMinutesToday,
    nextEvent: nextEvent ? { title: nextEvent.title, startsInMin: nextEvent.startMin - nowMinutes } : null,
  };
}
