"use client";

import * as React from "react";
import { useActionState } from "react";
import { Flag, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { DeleteButton } from "@/components/common/delete-button";
import { keepValuesOnSubmit } from "@/lib/hooks/keep-values-on-submit";
import { initialActionState } from "@/lib/validation/schemas";
import { relativeDayLabel } from "@/lib/time/zone";
import { cn } from "@/lib/utils";
import { createMilestone, toggleMilestone } from "@/server/actions/projects";

export type MilestoneItem = { id: string; title: string; due_date: string | null; completed_at: string | null };

/** Milestones for a project or a goal: add, tick off, delete. */
export function Milestones({ parent, items, today }: { parent: { project_id?: string; goal_id?: string }; items: MilestoneItem[]; today: string }) {
  const [state, formAction, pending] = useActionState(createMilestone, initialActionState);
  const formRef = React.useRef<HTMLFormElement>(null);
  const [optimistic, setDone] = React.useOptimistic(items, (s, c: { id: string; done: boolean }) =>
    s.map((m) => (m.id === c.id ? { ...m, completed_at: c.done ? new Date().toISOString() : null } : m)),
  );
  const [, start] = React.useTransition();
  React.useEffect(() => {
    if (state.ok) formRef.current?.reset();
  }, [state]);

  return (
    <div className="flex flex-col gap-3">
      {optimistic.length === 0 ? (
        <p className="text-[13px] text-ink-3">Break the work into a few checkpoints. Reaching one moves the progress bar.</p>
      ) : (
        <ol className="flex flex-col">
          {optimistic.map((m) => {
            const late = !m.completed_at && m.due_date && m.due_date < today;
            return (
              <li key={m.id} className="group flex items-center gap-2.5 py-1.5">
                <input
                  type="checkbox"
                  checked={!!m.completed_at}
                  aria-label={m.title}
                  onChange={(e) =>
                    start(async () => {
                      setDone({ id: m.id, done: e.target.checked });
                      const r = await toggleMilestone({ id: m.id, done: e.target.checked });
                      if (!r.ok) toast.error(r.message);
                    })
                  }
                  className="size-4 shrink-0 accent-[var(--color-lume)]"
                />
                <span className={cn("min-w-0 flex-1 truncate text-sm", m.completed_at ? "text-ink-3 line-through" : "text-ink-1")}>{m.title}</span>
                {m.due_date && (
                  <span className={cn("font-numeric shrink-0 text-[12px]", late ? "text-signal" : "text-ink-3")}>{relativeDayLabel(m.due_date, today)}</span>
                )}
                <span className="opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                  <DeleteButton kind="milestone" id={m.id} title={m.title} />
                </span>
              </li>
            );
          })}
        </ol>
      )}
      <form ref={formRef} action={formAction} onSubmit={keepValuesOnSubmit(formAction)} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2" noValidate>
        {parent.project_id && <input type="hidden" name="project_id" value={parent.project_id} />}
        {parent.goal_id && <input type="hidden" name="goal_id" value={parent.goal_id} />}
        <div className="relative col-span-2">
          <Flag aria-hidden className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-ink-4" />
          <Input name="title" placeholder="New milestone" aria-label="New milestone" className="pl-8" maxLength={200} aria-invalid={!!state.fieldErrors?.title} />
        </div>
        <Input name="due_date" type="date" aria-label="Milestone date (optional)" className="min-w-0" />
        <Button type="submit" variant="secondary" disabled={pending} aria-label="Add milestone">
          <Plus />
        </Button>
      </form>
      {!state.ok && (state.fieldErrors?.title?.[0] || state.message) && (
        <p className="text-[13px] text-signal">{state.fieldErrors?.title?.[0] ?? state.message}</p>
      )}
    </div>
  );
}
