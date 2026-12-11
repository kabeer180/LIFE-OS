import * as React from "react";
import { cn } from "@/lib/utils";

export function Kbd({ className, ...props }: React.ComponentProps<"kbd">) {
  return (
    <kbd
      className={cn(
        "inline-flex h-5 min-w-5 items-center justify-center rounded border border-line bg-surface-2 px-1 text-[11px] font-medium text-ink-3",
        className,
      )}
      {...props}
    />
  );
}

export function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return <div aria-hidden className={cn("animate-pulse rounded-md bg-surface-2", className)} {...props} />;
}

export function Panel({ className, ...props }: React.ComponentProps<"section">) {
  return (
    <section
      className={cn("rounded-[var(--radius-panel)] border border-line bg-surface-1", className)}
      {...props}
    />
  );
}

export function SectionHeading({
  id,
  title,
  detail,
  action,
  className,
}: {
  id?: string;
  title: string;
  detail?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex items-baseline justify-between gap-3", className)}>
      <div className="flex items-baseline gap-2">
        <h2 id={id} className="text-[15px] font-semibold text-ink-1">{title}</h2>
        {detail ? <span className="text-sm text-ink-3">{detail}</span> : null}
      </div>
      {action}
    </div>
  );
}

export function EmptyState({
  title,
  body,
  action,
  className,
}: {
  title: string;
  body?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-start gap-2 py-6", className)}>
      <p className="text-sm font-medium text-ink-2">{title}</p>
      {body ? <p className="max-w-[46ch] text-sm leading-relaxed text-ink-3">{body}</p> : null}
      {action ? <div className="pt-1">{action}</div> : null}
    </div>
  );
}

const priorityStyles: Record<number, { label: string; className: string }> = {
  4: { label: "Urgent", className: "text-signal" },
  3: { label: "High", className: "text-brass" },
  2: { label: "Medium", className: "text-ink-3" },
  1: { label: "Low", className: "text-ink-4" },
};

export function PriorityMark({ priority, className }: { priority: number; className?: string }) {
  const p = priorityStyles[priority] ?? priorityStyles[2];
  const bars = Math.max(1, Math.min(4, priority));
  return (
    <span className={cn("inline-flex items-end gap-[2px]", p.className, className)} title={`${p.label} priority`}>
      <span className="sr-only">{p.label} priority</span>
      {[1, 2, 3, 4].map((i) => (
        <span
          key={i}
          aria-hidden
          className={cn("w-[3px] rounded-[1px] bg-current", i <= bars ? "opacity-100" : "opacity-20")}
          style={{ height: 4 + i * 2 }}
        />
      ))}
    </span>
  );
}

export const PRIORITY_LABELS: Record<number, string> = { 1: "Low", 2: "Medium", 3: "High", 4: "Urgent" };
