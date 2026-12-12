"use client";

import * as React from "react";
import { Check } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { toggleHabitToday } from "@/server/actions/habits";

export function HabitToggle({ id, name, done, detail }: { id: string; name: string; done: boolean; detail?: string | null }) {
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
      <span className={cn("min-w-0 flex-1 truncate", optimistic ? "text-ink-3 line-through decoration-ink-4" : "text-ink-1")}>{name}</span>
      {detail && <span className="font-numeric shrink-0 text-[12px] text-ink-3">{detail}</span>}
    </button>
  );
}
