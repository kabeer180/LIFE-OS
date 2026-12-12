"use client";

import * as React from "react";
import { Check } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { setTaskStatus } from "@/server/actions/tasks";

/** Round completion toggle with optimistic feedback. */
export function TaskCheck({ id, title, done, size = "md" }: { id: string; title: string; done: boolean; size?: "sm" | "md" }) {
  const [optimistic, setOptimistic] = React.useOptimistic(done);
  const [pending, start] = React.useTransition();

  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={optimistic}
      aria-label={optimistic ? `Mark “${title}” as not done` : `Mark “${title}” as done`}
      disabled={pending}
      onClick={() =>
        start(async () => {
          setOptimistic(!optimistic);
          const r = await setTaskStatus({ id, status: optimistic ? "todo" : "done" });
          if (!r.ok) toast.error(r.message ?? "Couldn't update the task.");
          else if (r.message) toast.success(r.message);
        })
      }
      className={cn(
        "grid shrink-0 place-items-center rounded-full border transition-colors",
        size === "sm" ? "size-4" : "size-[18px]",
        optimistic ? "border-lume bg-lume text-canvas" : "border-line-strong hover:border-lume",
      )}
    >
      {optimistic && <Check className="size-3" strokeWidth={3} />}
    </button>
  );
}
