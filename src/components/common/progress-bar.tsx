import { cn } from "@/lib/utils";
import type { ScheduleHealth } from "@/lib/goals/progress";

/**
 * A thin horizontal progress bar. `expected` draws a tick where progress
 * should be by now, so falling behind is visible at a glance.
 */
export function ProgressBar({
  value,
  expected,
  label,
  className,
  tone = "lume",
}: {
  value: number | null;
  expected?: number | null;
  label: string;
  className?: string;
  tone?: "lume" | "brass" | "signal";
}) {
  const pct = value == null ? 0 : Math.round(Math.max(0, Math.min(1, value)) * 100);
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={value == null ? undefined : pct}
      aria-valuetext={value == null ? "Not measured yet" : `${pct}%`}
      className={cn("relative h-1.5 w-full overflow-hidden rounded-full bg-surface-3", className)}
    >
      <div
        className={cn(
          "h-full rounded-full transition-[width] duration-500",
          tone === "lume" ? "bg-lume" : tone === "brass" ? "bg-brass" : "bg-signal",
        )}
        style={{ width: `${pct}%` }}
      />
      {expected != null && expected > 0 && expected < 1 && (
        <span aria-hidden className="absolute inset-y-0 w-px bg-ink-2" style={{ left: `${Math.round(expected * 100)}%` }} />
      )}
    </div>
  );
}

const HEALTH: Record<ScheduleHealth["status"], { label: string; className: string } | null> = {
  no_dates: null,
  on_track: { label: "On track", className: "border-lume/40 text-lume" },
  behind: { label: "Behind", className: "border-brass/50 text-brass" },
  overdue: { label: "Past target", className: "border-signal/50 text-signal" },
  done: { label: "Done", className: "border-lume/40 text-lume" },
};

export function HealthBadge({ health }: { health: ScheduleHealth }) {
  const h = HEALTH[health.status];
  if (!h) return null;
  return <span className={cn("inline-flex h-5 items-center rounded-full border px-2 text-[11px] font-medium", h.className)}>{h.label}</span>;
}

export function healthTone(health: ScheduleHealth): "lume" | "brass" | "signal" {
  return health.status === "behind" ? "brass" : health.status === "overdue" ? "signal" : "lume";
}

export function healthDetail(health: ScheduleHealth): string | null {
  if (health.daysLeft == null) return null;
  if (health.daysLeft < 0) return `${-health.daysLeft} ${health.daysLeft === -1 ? "day" : "days"} past target`;
  if (health.daysLeft === 0) return "Target is today";
  return `${health.daysLeft} ${health.daysLeft === 1 ? "day" : "days"} left`;
}
