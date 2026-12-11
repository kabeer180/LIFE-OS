"use client";

import * as React from "react";
import { Check } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { toggleHabitToday } from "@/server/actions/habits";

export function HabitToggle({ id, name, done }: { id: string; name: string; done: boolean }) {
  const [optimistic, setOptimistic] = React.useOptimistic(done);
  const [pending, start] = React.useTransition();
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={optimistic}
      disabled={pending}
      onClick={() =>
        start(async () => {
          setOptimistic(!optimistic);
          const r = await toggleHabitToday({ habitId: id, done: !optimistic });
          if (!r.ok) toast.error(r.message);
        })
      }
      className="flex w-full items-center gap-3 rounded-[var(--radius-control)] px-2 py-2 text-left text-sm transition-colors hover:bg-surface-2"
    >
      <span
        className={cn(
          "grid size-[18px] place-items-center rounded-[5px] border transition-colors",
          optimistic ? "border-lume bg-lume text-canvas" : "border-line-strong",
        )}
      >
        {optimistic && <Check className="size-3" strokeWidth={3} />}
      </span>
      <span className={cn("truncate", optimistic ? "text-ink-3 line-through decoration-ink-4" : "text-ink-1")}>{name}</span>
    </button>
  );
}
