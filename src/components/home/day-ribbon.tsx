"use client";

import * as React from "react";
import { motion, useReducedMotion } from "motion/react";
import { cn } from "@/lib/utils";
import type { RibbonEvent } from "@/server/queries/home";

type Props = {
  timeZone: string;
  dayStartMin: number;
  dayEndMin: number;
  initialNowMinutes: number;
  events: RibbonEvent[];
  deadlines: { id: string; title: string; minute: number }[];
  tracked: { id: string; startMin: number; endMin: number; running: boolean }[];
  allDay: { id: string; title: string }[];
};

function nowMinutesIn(timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date());
  const h = Number(parts.find((p) => p.type === "hour")?.value ?? 0) % 24;
  const m = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  return h * 60 + m;
}

const fmt = (min: number) => `${String(Math.floor(min / 60) % 24).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;

const EVENT_TINT: Record<string, string> = {
  exam: "border-signal/50 bg-signal/12 text-ink-1",
  focus: "border-brass/50 bg-brass/10 text-ink-1",
  deadline: "border-signal/50 bg-signal/12 text-ink-1",
};

/**
 * The day as an instrument: your waking hours left to right, events as blocks,
 * timed deadlines as ticks, tracked focus as a lume trace, and a brass hand at now.
 */
export function DayRibbon({ timeZone, dayStartMin, dayEndMin, initialNowMinutes, events, deadlines, tracked, allDay }: Props) {
  const reduce = useReducedMotion();
  const [now, setNow] = React.useState(initialNowMinutes);

  React.useEffect(() => {
    const tick = () => setNow(nowMinutesIn(timeZone));
    const id = window.setInterval(tick, 30_000);
    return () => window.clearInterval(id);
  }, [timeZone]);

  const span = Math.max(60, dayEndMin - dayStartMin);
  // On narrow screens the ribbon scrolls; start with the current time in view.
  const scrollRef = React.useRef<HTMLDivElement>(null);
  const initialNow = React.useRef(initialNowMinutes);
  React.useEffect(() => {
    const el = scrollRef.current;
    if (!el || el.scrollWidth <= el.clientWidth) return;
    const span0 = Math.max(60, dayEndMin - dayStartMin);
    const x = ((initialNow.current - dayStartMin) / span0) * el.scrollWidth;
    el.scrollLeft = Math.max(0, x - el.clientWidth * 0.6);
  }, [dayStartMin, dayEndMin]);

  const pct = (m: number) => `${(Math.max(0, Math.min(span, m - dayStartMin)) / span) * 100}%`;
  const hours: number[] = [];
  for (let h = Math.ceil(dayStartMin / 60); h * 60 <= dayEndMin; h++) hours.push(h);
  const labelEvery = span > 14 * 60 ? 3 : 2;
  const nowInside = now >= dayStartMin && now <= dayEndMin;

  return (
    <div className="space-y-2">
      {allDay.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {allDay.map((e) => (
            <span key={e.id} className="rounded-full border border-sky/30 bg-sky/10 px-2.5 py-0.5 text-[12px] text-sky">
              {e.title}
            </span>
          ))}
        </div>
      )}
      <div ref={scrollRef} className="scrollbar-thin -mx-1 overflow-x-auto px-1 pb-1">
        <div className="relative h-[124px] min-w-[680px]" role="img" aria-label={`Your day from ${fmt(dayStartMin)} to ${fmt(dayEndMin)}: ${events.length} events, ${deadlines.length} timed deadlines.`}>
          {/* Hour grid */}
          {hours.map((h) => (
            <div key={h} className="absolute inset-y-0" style={{ left: pct(h * 60) }}>
              <div className={cn("absolute top-5 bottom-6 w-px", h % labelEvery === 0 ? "bg-line" : "bg-line/50")} />
              {h % labelEvery === 0 && (
                <span className="font-numeric absolute bottom-0 -translate-x-1/2 text-[11px] text-ink-4">{fmt(h * 60)}</span>
              )}
            </div>
          ))}

          {/* Past shading */}
          {nowInside && <div className="absolute top-5 bottom-6 left-0 bg-gradient-to-r from-transparent to-surface-1/60" style={{ width: pct(now) }} />}

          {/* Events */}
          {events.map((e) => {
            const left = Math.max(e.startMin, dayStartMin);
            const width = Math.max(e.endMin, left + 15) - left;
            return (
              <div
                key={e.id}
                title={`${e.title} (${e.label})`}
                className={cn(
                  "absolute top-8 h-12 overflow-hidden rounded-[6px] border px-2 py-1.5",
                  EVENT_TINT[e.category] ?? "border-sky/40 bg-sky/10 text-ink-1",
                )}
                style={{ left: pct(left), width: `${(width / span) * 100}%` }}
              >
                <p className="truncate text-[12px] font-medium leading-tight">{e.title}</p>
                <p className="font-numeric truncate text-[11px] text-ink-3">{e.label}</p>
              </div>
            );
          })}

          {/* Timed deadlines */}
          {deadlines.map((d) => (
            <div key={d.id} className="absolute top-3 -translate-x-1/2" style={{ left: pct(d.minute) }} title={`Due ${fmt(d.minute)}: ${d.title}`}>
              <div className="h-3 w-[3px] rounded-full bg-signal" />
            </div>
          ))}

          {/* Tracked focus */}
          {tracked.map((t) => (
            <div
              key={t.id}
              className={cn("absolute bottom-[26px] h-[3px] rounded-full bg-lume", t.running && "animate-pulse")}
              style={{ left: pct(t.startMin), width: `${(Math.max(2, t.endMin - Math.max(t.startMin, dayStartMin)) / span) * 100}%` }}
              title="Tracked focus"
            />
          ))}

          {/* Now hand */}
          {nowInside && (
            <motion.div
              data-now-hand
              className="absolute top-0 bottom-5 w-0"
              initial={reduce ? false : { left: "0%" }}
              animate={{ left: pct(now) }}
              transition={{ duration: reduce ? 0 : 1.1, ease: [0.25, 1, 0.5, 1] }}
            >
              <div className="absolute top-4 bottom-0 -left-px w-[2px] rounded-full bg-brass" />
              <div className="absolute top-[11px] -left-[4px] size-[10px] rounded-full border-2 border-brass bg-canvas" />
              <span className="font-numeric absolute -top-1 left-2 text-[11px] font-medium text-brass">{fmt(now)}</span>
            </motion.div>
          )}
        </div>
      </div>
      <div className="flex flex-wrap gap-x-5 gap-y-1 text-[12px] text-ink-3">
        <Legend swatch="h-2.5 w-4 rounded-[3px] border border-sky/40 bg-sky/10" label="Events" />
        <Legend swatch="h-2.5 w-[3px] rounded-full bg-signal" label="Timed deadlines" />
        <Legend swatch="h-[3px] w-4 rounded-full bg-lume" label="Focus you tracked" />
      </div>
    </div>
  );
}

function Legend({ swatch, label }: { swatch: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span aria-hidden className={swatch} />
      {label}
    </span>
  );
}
