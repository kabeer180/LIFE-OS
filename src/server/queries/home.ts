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
import { stalledDays } from "@/lib/goals/progress";
import { indexLogs, isScheduledOn, startOfWeek, weekTotal } from "@/lib/habits/stats";
import { loadOccurrences } from "./calendar";
import { goalStats } from "./goals";
import { projectProgress } from "./projects";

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
  goals: { id: string; title: string; category: string; target_date: string | null; progress: number | null; basis: string; stalled: number | null }[];
  projects: { id: string; name: string; target_date: string | null; progress: number | null; basis: string }[];
  habits: { id: string; name: string; cadence: string; target_count: number; doneToday: boolean; dueToday: boolean; detail: string | null }[];
  plan: {
    planned: boolean;
    shutDown: boolean;
    intention: string | null;
    top: { id: string; title: string; done: boolean }[];
  };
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

  const [openRes, doneRes, occurrences, goalsRes, projectsRes, habitsRes, notesRes, timeRes, planRes, logsRes] = await Promise.all([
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
    loadOccurrences(supabase, dayStart, horizonEnd, tz),
    supabase
      .from("goals")
      .select("id, title, category, target_date, status, progress_mode, metric_unit, metric_start, metric_target, metric_current, manual_progress, progress_updated_at")
      .eq("status", "active")
      .order("target_date", { ascending: true, nullsFirst: false })
      .limit(20),
    supabase
      .from("projects")
      .select("id, name, target_date")
      .in("status", ["planning", "active"])
      .order("position", { ascending: true })
      .limit(6),
    supabase
      .from("habits")
      .select("id, name, cadence, target_count, weekdays, created_at")
      .is("archived_at", null)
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
    supabase.from("daily_plans").select("top_task_ids, intention, planned_at, shutdown_at").eq("plan_date", today).maybeSingle(),
    supabase.from("habit_logs").select("habit_id, log_date, count, kind").gte("log_date", addDays(today, -6)).lte("log_date", today).limit(1000),
  ]);

  const firstError = [openRes, doneRes, goalsRes, projectsRes, habitsRes, notesRes, timeRes, planRes, logsRes].find((r) => r.error)?.error;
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

  const events = occurrences.map((o) => ({
    id: o.key,
    title: o.title,
    category: o.category,
    starts_at: new Date(o.start).toISOString(),
    ends_at: new Date(o.end).toISOString(),
    all_day: o.all_day,
  }));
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
  const plan = planRes.data;
  const plannedIds = plan?.planned_at ? plan.top_task_ids : [];
  const focus = recommendFocus(openTasks, {
    plannedTaskIds: new Set(plannedIds),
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

  const [gStats, pStats] = await Promise.all([
    goalStats(supabase, goalsRaw),
    projectProgress(
      supabase,
      (projectsRes.data ?? []).map((p) => p.id),
    ),
  ]);
  const goals = goalsRaw
    .map((g) => {
      const st = gStats.get(g.id)!;
      return { id: g.id, title: g.title, category: g.category, target_date: g.target_date, progress: st.value, basis: st.basis, stalled: stalledDays(g, now) };
    })
    // Stalled goals first, so they get attention; then by target date.
    .sort((a, b) => (b.stalled ?? -1) - (a.stalled ?? -1))
    .slice(0, 6);

  const projects = (projectsRes.data ?? []).map((p) => {
    const st = pStats.get(p.id)!;
    return { id: p.id, name: p.name, target_date: p.target_date, progress: st.value, basis: st.basis };
  });

  const logsByHabit = new Map<string, { log_date: string; count: number; kind: string }[]>();
  for (const l of logsRes.data ?? []) logsByHabit.set(l.habit_id, [...(logsByHabit.get(l.habit_id) ?? []), l]);
  const weekStart = startOfWeek(today, viewer.profile.week_starts_on);
  const habits = (habitsRes.data ?? []).map((h) => {
    const logs = indexLogs(logsByHabit.get(h.id) ?? []);
    const log = logs.get(today);
    const def = { cadence: h.cadence, target_count: h.target_count, weekdays: h.weekdays, created_on: today };
    if (h.cadence === "weekly") {
      // Only this week's last 7 days are loaded; days before the week starts are ignored by weekTotal.
      const total = weekTotal(logs, weekStart, today).total;
      return { id: h.id, name: h.name, cadence: h.cadence, target_count: h.target_count, doneToday: total >= h.target_count, dueToday: true, detail: `${total}/${h.target_count} this week` };
    }
    const skipped = log?.kind === "skip";
    const count = log?.kind === "done" ? log.count : 0;
    return {
      id: h.id,
      name: h.name,
      cadence: h.cadence,
      target_count: h.target_count,
      doneToday: count >= h.target_count,
      dueToday: isScheduledOn(def, today),
      detail: skipped ? "Rest day" : h.target_count > 1 ? `${count}/${h.target_count}` : null,
    };
  });

  const openById = new Map(openTasks.map((t) => [t.id, t]));
  const doneById = new Map(completedToday.map((t) => [t.id, t]));
  const planTop = plannedIds
    .map((id) => {
      const open = openById.get(id);
      if (open) return { id, title: open.title, done: false };
      const done = doneById.get(id);
      return done ? { id, title: done.title, done: true } : null;
    })
    .filter((t): t is { id: string; title: string; done: boolean } => t !== null);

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
    plan: { planned: !!plan?.planned_at, shutDown: !!plan?.shutdown_at, intention: plan?.intention ?? null, top: planTop },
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
