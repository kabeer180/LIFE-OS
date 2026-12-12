"use client";

import * as React from "react";
import Link from "next/link";
import { AlertTriangle, ChevronLeft, ChevronRight, Flag, MapPin, Repeat } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/misc";
import { useShell } from "@/components/shell/shell-context";
import { CATEGORY_LABELS } from "@/lib/calendar/categories";
import { addDays, relativeDayLabel, weekdayOf } from "@/lib/time/zone";
import { cn } from "@/lib/utils";
import { EventDialog } from "./event-dialog";

export type CalendarView = "agenda" | "day" | "week" | "month";

export type CalendarItem = {
  key: string;
  id: string;
  title: string;
  category: string;
  location: string | null;
  description: string | null;
  allDay: boolean;
  recurring: boolean;
  rule: string | null;
  taskId: string | null;
  /** Local date this occurrence starts on. */
  date: string;
  /** Local dates inside the visible range that this occurrence covers. */
  days: string[];
  start: number;
  end: number;
  /** Minutes since local midnight on the start day. */
  startMin: number;
  endMin: number;
  conflict: boolean;
  remindOffset: number | null;
};

export type DeadlineItem = { id: string; title: string; date: string; time: string | null; priority: number };

const TONE: Record<string, string> = {
  exam: "border-signal/60 bg-signal/12 text-ink-1",
  deadline: "border-signal/60 bg-signal/12 text-ink-1",
  focus: "border-brass/60 bg-brass/12 text-ink-1",
  class: "border-sky/60 bg-sky/12 text-ink-1",
  meeting: "border-iris/60 bg-iris/12 text-ink-1",
  workout: "border-lume/60 bg-lume/12 text-ink-1",
};
const toneOf = (category: string) => TONE[category] ?? "border-line-strong bg-surface-3 text-ink-1";

const DAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const PX_PER_MIN = 0.8;

function fmtClock(ms: number, tz: string) {
  return new Date(ms).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit", timeZone: tz });
}

function fmtDate(date: string, opts: Intl.DateTimeFormatOptions) {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString(undefined, { ...opts, timeZone: "UTC" });
}

function hhmm(min: number) {
  const m = Math.max(0, Math.min(24 * 60 - 1, min));
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

function hourLabel(min: number) {
  const h = Math.floor(min / 60) % 24;
  const suffix = h < 12 ? "am" : "pm";
  return `${h % 12 === 0 ? 12 : h % 12}${suffix}`;
}

export function CalendarView(props: {
  view: CalendarView;
  date: string;
  today: string;
  timeZone: string;
  rangeStart: string;
  rangeDays: number;
  items: CalendarItem[];
  deadlines: DeadlineItem[];
  gridStart: number;
  gridEnd: number;
  nowIso: string;
}) {
  const { view, date, today, timeZone, rangeStart, rangeDays, items, deadlines } = props;
  const [editing, setEditing] = React.useState<CalendarItem | null>(null);
  const conflictCount = new Set(items.filter((i) => i.conflict).map((i) => i.key)).size;

  const step = view === "day" ? 1 : view === "week" ? 7 : view === "agenda" ? 14 : 0;
  const prev = view === "month" ? shiftMonth(date, -1) : addDays(date, -step);
  const next = view === "month" ? shiftMonth(date, 1) : addDays(date, step);
  const href = (v: CalendarView, d: string) => `/calendar?view=${v}&date=${d}`;

  const title =
    view === "month"
      ? fmtDate(date, { month: "long", year: "numeric" })
      : view === "day"
        ? fmtDate(date, { weekday: "long", day: "numeric", month: "long" })
        : `${fmtDate(rangeStart, { day: "numeric", month: "short" })} – ${fmtDate(addDays(rangeStart, rangeDays - 1), { day: "numeric", month: "short", year: "numeric" })}`;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button asChild variant="secondary" size="sm">
          <Link href={href(view, today)}>Today</Link>
        </Button>
        <div className="flex">
          <Button asChild variant="ghost" size="icon-sm" aria-label="Previous">
            <Link href={href(view, prev)}>
              <ChevronLeft />
            </Link>
          </Button>
          <Button asChild variant="ghost" size="icon-sm" aria-label="Next">
            <Link href={href(view, next)}>
              <ChevronRight />
            </Link>
          </Button>
        </div>
        <h3 className="text-[15px] font-semibold text-ink-1">{title}</h3>
        {conflictCount > 0 && (
          <span className="inline-flex items-center gap-1 rounded-full border border-signal/40 bg-signal/10 px-2 py-0.5 text-[12px] text-signal">
            <AlertTriangle className="size-3" /> {conflictCount} overlapping
          </span>
        )}
        <nav aria-label="Calendar view" className="ml-auto inline-flex rounded-[var(--radius-control)] border border-line bg-canvas p-0.5">
          {(["agenda", "day", "week", "month"] as const).map((v) => (
            <Link
              key={v}
              href={href(v, date)}
              aria-current={view === v ? "page" : undefined}
              className={cn(
                "inline-flex h-8 items-center rounded-[5px] px-3 text-sm capitalize transition-colors",
                view === v ? "bg-surface-3 text-ink-1" : "text-ink-3 hover:text-ink-1",
              )}
            >
              {v}
            </Link>
          ))}
        </nav>
      </div>

      {view === "agenda" && <Agenda {...props} onOpen={setEditing} />}
      {(view === "day" || view === "week") && <TimeGrid {...props} onOpen={setEditing} />}
      {view === "month" && <Month {...props} onOpen={setEditing} />}
      {deadlines.length > 0 && view !== "agenda" && view !== "month" && (
        <p className="text-[12px] text-ink-4">Task deadlines appear with a flag. Open a task to change its date.</p>
      )}

      <EventDialog item={editing} timeZone={timeZone} onClose={() => setEditing(null)} />
    </div>
  );
}

function shiftMonth(date: string, delta: number) {
  const y = Number(date.slice(0, 4));
  const m = Number(date.slice(5, 7)) - 1 + delta;
  const d = new Date(Date.UTC(y, m, 1));
  return d.toISOString().slice(0, 10);
}

function EventChip({ item, timeZone, onOpen, compact }: { item: CalendarItem; timeZone: string; onOpen: (i: CalendarItem) => void; compact?: boolean }) {
  return (
    <button
      type="button"
      onClick={() => onOpen(item)}
      className={cn("flex w-full min-w-0 items-center gap-1 truncate rounded border-l-2 px-1.5 text-left text-[12px] hover:brightness-125", toneOf(item.category), compact ? "h-5" : "h-6")}
      title={item.title}
    >
      {item.conflict && <AlertTriangle aria-label="Overlaps another event" className="size-3 shrink-0 text-signal" />}
      {!item.allDay && <span className="font-numeric shrink-0 text-ink-3">{fmtClock(item.start, timeZone)}</span>}
      <span className="truncate">{item.title}</span>
    </button>
  );
}

function DeadlineChip({ d, compact }: { d: DeadlineItem; compact?: boolean }) {
  return (
    <Link
      href={`/tasks/${d.id}`}
      className={cn("flex min-w-0 items-center gap-1 truncate rounded px-1.5 text-[12px] text-ink-2 hover:bg-surface-3", compact ? "h-5" : "h-6")}
      title={`Due: ${d.title}`}
    >
      <Flag className={cn("size-3 shrink-0", d.priority >= 4 ? "text-signal" : d.priority === 3 ? "text-brass" : "text-ink-4")} />
      {d.time && <span className="font-numeric shrink-0 text-ink-3">{d.time}</span>}
      <span className="truncate">{d.title}</span>
    </Link>
  );
}

function Agenda({
  items,
  deadlines,
  rangeStart,
  rangeDays,
  today,
  timeZone,
  onOpen,
}: {
  items: CalendarItem[];
  deadlines: DeadlineItem[];
  rangeStart: string;
  rangeDays: number;
  today: string;
  timeZone: string;
  onOpen: (i: CalendarItem) => void;
}) {
  const { openCapture } = useShell();
  const days = Array.from({ length: rangeDays }, (_, i) => addDays(rangeStart, i));
  const withContent = days.filter((d) => items.some((i) => i.days.includes(d)) || deadlines.some((t) => t.date === d));

  if (!withContent.length) {
    return (
      <EmptyState
        title="Nothing scheduled in these two weeks."
        body="Add classes, exams and focus blocks. They appear on your Home timeline and shape your focus recommendation."
        action={
          <Button size="sm" onClick={() => openCapture("event", { date: rangeStart >= today ? rangeStart : today })}>
            Add an event
          </Button>
        }
      />
    );
  }

  return (
    <div className="flex flex-col gap-7">
      {withContent.map((day) => {
        const dayItems = items.filter((i) => i.days.includes(day));
        const dayDeadlines = deadlines.filter((t) => t.date === day);
        return (
          <section key={day} aria-labelledby={`day-${day}`}>
            <h3 id={`day-${day}`} className="mb-2 flex items-baseline gap-2 text-[15px] font-semibold text-ink-1">
              {relativeDayLabel(day, today)}
              <Link href={`/calendar?view=day&date=${day}`} className="text-[12px] font-normal text-ink-4 hover:text-ink-2">
                {fmtDate(day, { weekday: "short", day: "numeric", month: "short" })}
              </Link>
            </h3>
            <ul className="divide-y divide-line border-y border-line">
              {dayItems.map((e) => (
                <li key={e.key}>
                  <button type="button" onClick={() => onOpen(e)} className="flex w-full items-center gap-4 py-3 text-left hover:bg-surface-1">
                    <span className="font-numeric w-32 shrink-0 text-[13px] text-ink-2">
                      {e.allDay ? "All day" : `${fmtClock(e.start, timeZone)}–${fmtClock(e.end, timeZone)}`}
                    </span>
                    <span aria-hidden className={cn("h-8 w-[3px] shrink-0 rounded-full border-l-[3px]", toneOf(e.category))} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5 truncate text-sm text-ink-1">
                        {e.title}
                        {e.recurring && <Repeat aria-label="Repeats" className="size-3 shrink-0 text-ink-4" />}
                      </span>
                      <span className="flex items-center gap-1 truncate text-[12px] text-ink-3">
                        {CATEGORY_LABELS[e.category] ?? "Event"}
                        {e.location && (
                          <>
                            <MapPin aria-hidden className="ml-1 size-3" /> {e.location}
                          </>
                        )}
                      </span>
                    </span>
                    {e.conflict && (
                      <span className="inline-flex shrink-0 items-center gap-1 text-[12px] text-signal">
                        <AlertTriangle className="size-3.5" /> Overlaps
                      </span>
                    )}
                  </button>
                </li>
              ))}
              {dayDeadlines.map((t) => (
                <li key={`task-${t.id}`} className="flex items-center gap-4 py-2.5">
                  <span className="font-numeric w-32 shrink-0 text-[13px] text-ink-3">{t.time ? `Due ${t.time}` : "Due"}</span>
                  <span className="min-w-0 flex-1">
                    <DeadlineChip d={t} />
                  </span>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

type Placed = CalendarItem & { lane: number; lanes: number };

/** Places overlapping events side by side in lanes. */
function layoutDay(items: CalendarItem[]): Placed[] {
  const sorted = [...items].sort((a, b) => a.startMin - b.startMin || b.endMin - a.endMin);
  const out: Placed[] = [];
  let cluster: Placed[] = [];
  let clusterEnd = -1;
  const flush = () => {
    const lanes = Math.max(1, ...cluster.map((p) => p.lane + 1));
    for (const p of cluster) p.lanes = lanes;
    out.push(...cluster);
    cluster = [];
  };
  for (const it of sorted) {
    const end = Math.max(it.endMin, it.startMin + 15);
    if (cluster.length && it.startMin >= clusterEnd) flush();
    const used = new Set(cluster.filter((p) => Math.max(p.endMin, p.startMin + 15) > it.startMin).map((p) => p.lane));
    let lane = 0;
    while (used.has(lane)) lane++;
    cluster.push({ ...it, lane, lanes: 1 });
    clusterEnd = Math.max(clusterEnd, end);
  }
  if (cluster.length) flush();
  return out;
}

function TimeGrid({
  view,
  items,
  deadlines,
  rangeStart,
  rangeDays,
  today,
  timeZone,
  gridStart,
  gridEnd,
  nowIso,
  onOpen,
}: {
  view: CalendarView;
  items: CalendarItem[];
  deadlines: DeadlineItem[];
  rangeStart: string;
  rangeDays: number;
  today: string;
  timeZone: string;
  gridStart: number;
  gridEnd: number;
  nowIso: string;
  onOpen: (i: CalendarItem) => void;
}) {
  const { openCapture } = useShell();
  const days = Array.from({ length: rangeDays }, (_, i) => addDays(rangeStart, i));
  const height = (gridEnd - gridStart) * PX_PER_MIN;
  const hours: number[] = [];
  for (let m = gridStart; m < gridEnd; m += 60) hours.push(m);
  const nowParts = new Date(nowIso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone });
  const nowMin = Number(nowParts.slice(0, 2)) * 60 + Number(nowParts.slice(3, 5));
  const cols = view === "week" ? "grid-cols-[48px_repeat(7,minmax(0,1fr))]" : "grid-cols-[48px_minmax(0,1fr)]";

  const allDayRow = days.map((d) => ({
    day: d,
    events: items.filter((i) => i.allDay && i.days.includes(d)),
    deadlines: deadlines.filter((t) => t.date === d),
  }));
  const hasAllDay = allDayRow.some((r) => r.events.length || r.deadlines.length);

  return (
    <div className="overflow-x-auto rounded-[var(--radius-panel)] border border-line bg-surface-1">
      <div className={cn("min-w-[640px]", view === "day" && "min-w-0")}>
        <div className={cn("sticky top-0 z-10 grid border-b border-line bg-surface-1", cols)}>
          <div />
          {days.map((d) => (
            <Link
              key={d}
              href={`/calendar?view=day&date=${d}`}
              className={cn("flex flex-col items-center py-2 text-[12px] hover:bg-surface-2", d === today ? "text-brass" : "text-ink-3")}
            >
              <span>{DAY_SHORT[weekdayOf(d)]}</span>
              <span className={cn("font-numeric text-base", d === today ? "text-brass" : "text-ink-1")}>{Number(d.slice(8))}</span>
            </Link>
          ))}
        </div>
        {hasAllDay && (
          <div className={cn("grid border-b border-line", cols)}>
            <div className="px-1 py-1.5 text-right text-[10px] text-ink-4">All day</div>
            {allDayRow.map((r) => (
              <div key={r.day} className="flex min-w-0 flex-col gap-0.5 border-l border-line p-1">
                {r.events.map((e) => (
                  <EventChip key={e.key} item={e} timeZone={timeZone} onOpen={onOpen} compact />
                ))}
                {r.deadlines.map((t) => (
                  <DeadlineChip key={t.id} d={t} compact />
                ))}
              </div>
            ))}
          </div>
        )}
        <div className={cn("relative grid", cols)} style={{ height }}>
          <div className="relative">
            {hours.map((m) => (
              <span key={m} className="font-numeric absolute right-1.5 -translate-y-1/2 text-[10px] text-ink-4" style={{ top: (m - gridStart) * PX_PER_MIN }}>
                {m === gridStart ? "" : hourLabel(m)}
              </span>
            ))}
          </div>
          {days.map((d) => {
            const placed = layoutDay(items.filter((i) => !i.allDay && i.days[0] === d && i.endMin > gridStart && i.startMin < gridEnd));
            return (
              <div
                key={d}
                className="relative border-l border-line"
                onDoubleClick={(ev) => {
                  const rect = ev.currentTarget.getBoundingClientRect();
                  const minute = gridStart + Math.floor((ev.clientY - rect.top) / PX_PER_MIN / 15) * 15;
                  openCapture("event", { date: d, start_time: hhmm(minute), end_time: hhmm(minute + 60) });
                }}
              >
                {hours.map((m) => (
                  <div key={m} aria-hidden className="absolute inset-x-0 border-t border-line/60" style={{ top: (m - gridStart) * PX_PER_MIN }} />
                ))}
                {d === today && nowMin >= gridStart && nowMin <= gridEnd && (
                  <div aria-hidden className="absolute inset-x-0 z-[5] border-t-2 border-brass" style={{ top: (nowMin - gridStart) * PX_PER_MIN }} />
                )}
                {placed.map((e) => {
                  const top = (Math.max(e.startMin, gridStart) - gridStart) * PX_PER_MIN;
                  const h = Math.max(18, (Math.min(e.endMin, gridEnd) - Math.max(e.startMin, gridStart)) * PX_PER_MIN - 2);
                  return (
                    <button
                      key={e.key}
                      type="button"
                      onClick={() => onOpen(e)}
                      className={cn("absolute overflow-hidden rounded border-l-2 px-1.5 py-0.5 text-left text-[12px] leading-tight hover:brightness-125", toneOf(e.category), e.conflict && "ring-1 ring-signal/70")}
                      style={{ top, height: h, left: `calc(${(e.lane / e.lanes) * 100}% + 2px)`, width: `calc(${100 / e.lanes}% - 4px)` }}
                    >
                      <span className="block truncate font-medium">{e.title}</span>
                      {h > 30 && (
                        <span className="font-numeric block truncate text-ink-3">
                          {fmtClock(e.start, timeZone)}–{fmtClock(e.end, timeZone)}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
      <p className="border-t border-line px-3 py-2 text-[12px] text-ink-4">Double-click an empty time to add an event there.</p>
    </div>
  );
}

function Month({
  date,
  items,
  deadlines,
  rangeStart,
  today,
  timeZone,
  onOpen,
}: {
  date: string;
  items: CalendarItem[];
  deadlines: DeadlineItem[];
  rangeStart: string;
  today: string;
  timeZone: string;
  onOpen: (i: CalendarItem) => void;
}) {
  const days = Array.from({ length: 42 }, (_, i) => addDays(rangeStart, i));
  const month = date.slice(0, 7);
  return (
    <div className="overflow-hidden rounded-[var(--radius-panel)] border border-line bg-surface-1">
      <div className="grid grid-cols-7 border-b border-line">
        {days.slice(0, 7).map((d) => (
          <div key={d} className="py-2 text-center text-[12px] text-ink-3">
            {DAY_SHORT[weekdayOf(d)]}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {days.map((d, i) => {
          const dayItems = items.filter((e) => e.days.includes(d));
          const dayDeadlines = deadlines.filter((t) => t.date === d);
          const total = dayItems.length + dayDeadlines.length;
          const shownItems = dayItems.slice(0, 3);
          const shownDeadlines = dayDeadlines.slice(0, Math.max(0, 3 - shownItems.length));
          const more = total - shownItems.length - shownDeadlines.length;
          return (
            <div key={d} className={cn("flex min-h-24 min-w-0 flex-col gap-0.5 border-line p-1", i % 7 !== 0 && "border-l", i >= 7 && "border-t", d.slice(0, 7) !== month && "bg-canvas/60")}>
              <Link
                href={`/calendar?view=day&date=${d}`}
                className={cn(
                  "font-numeric grid size-6 place-items-center self-end rounded-full text-[12px] hover:bg-surface-3",
                  d === today ? "bg-brass text-brass-ink hover:bg-brass-strong" : d.slice(0, 7) === month ? "text-ink-2" : "text-ink-4",
                )}
                aria-label={fmtDate(d, { weekday: "long", day: "numeric", month: "long" })}
              >
                {Number(d.slice(8))}
              </Link>
              {shownItems.map((e) => (
                <EventChip key={e.key} item={e} timeZone={timeZone} onOpen={onOpen} compact />
              ))}
              {shownDeadlines.map((t) => (
                <DeadlineChip key={t.id} d={t} compact />
              ))}
              {more > 0 && (
                <Link href={`/calendar?view=day&date=${d}`} className="px-1.5 text-[11px] text-ink-3 hover:text-ink-1">
                  {more} more
                </Link>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
