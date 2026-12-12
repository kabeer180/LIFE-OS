"use client";

import * as React from "react";
import { useActionState } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/field";
import { keepValuesOnSubmit } from "@/lib/hooks/keep-values-on-submit";
import { initialActionState } from "@/lib/validation/schemas";
import { addWeeklyAction, checkInGoal } from "@/server/actions/goals";

/** Log a new value, percentage or note against a goal. */
export function CheckInForm({
  goalId,
  mode,
  unit,
  current,
}: {
  goalId: string;
  mode: string;
  unit: string | null;
  current: number | null;
}) {
  const [state, formAction, pending] = useActionState(checkInGoal, initialActionState);
  const formRef = React.useRef<HTMLFormElement>(null);
  const e = state.fieldErrors ?? {};
  React.useEffect(() => {
    if (state.ok) {
      toast.success(state.message ?? "Progress logged.");
      formRef.current?.reset();
    }
  }, [state]);

  return (
    <form ref={formRef} action={formAction} onSubmit={keepValuesOnSubmit(formAction)} className="grid gap-3" noValidate>
      <input type="hidden" name="goal_id" value={goalId} />
      {mode === "metric" && (
        <Field label={unit ? `New value (${unit})` : "New value"} htmlFor="checkin-value" errors={e.value}>
          <Input id="checkin-value" name="value" type="number" step="any" placeholder={current != null ? String(current) : ""} aria-invalid={!!e.value} />
        </Field>
      )}
      {mode === "manual" && (
        <Field label="Progress now (%)" htmlFor="checkin-progress" errors={e.progress ?? e.value}>
          <Input id="checkin-progress" name="progress" type="number" min={0} max={100} step={1} placeholder={current != null ? String(current) : ""} />
        </Field>
      )}
      <Field label="Note" htmlFor="checkin-note" errors={e.note ?? (mode !== "metric" && mode !== "manual" ? e.value : undefined)}>
        <Textarea id="checkin-note" name="note" rows={2} className="min-h-14" placeholder="What moved, what's in the way" maxLength={1000} />
      </Field>
      {!state.ok && state.message && <p className="text-[13px] text-signal">{state.message}</p>}
      <Button type="submit" variant="secondary" disabled={pending} className="w-fit">
        {pending ? "Logging…" : "Log check-in"}
      </Button>
    </form>
  );
}

/** Adds a task for this goal, due by the end of this week. */
export function WeeklyActionForm({ goalId }: { goalId: string }) {
  const [title, setTitle] = React.useState("");
  const [pending, start] = React.useTransition();
  return (
    <form
      className="flex gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        const value = title.trim();
        if (!value) return;
        start(async () => {
          const r = await addWeeklyAction({ goalId, title: value });
          if (r.ok) {
            toast.success(r.message ?? "Added.");
            setTitle("");
          } else toast.error(r.message ?? "Couldn't add the action.");
        });
      }}
    >
      <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="One step for this week" aria-label="Action for this week" maxLength={500} />
      <Button type="submit" variant="secondary" disabled={pending || !title.trim()} aria-label="Add action for this week">
        <Plus />
      </Button>
    </form>
  );
}
