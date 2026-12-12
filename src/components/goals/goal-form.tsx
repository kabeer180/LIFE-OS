"use client";

import * as React from "react";
import { useActionState } from "react";
import { Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { keepValuesOnSubmit } from "@/lib/hooks/keep-values-on-submit";
import { initialActionState } from "@/lib/validation/schemas";
import { AREA_LABELS, AREAS } from "@/lib/validation/planning";
import { cn } from "@/lib/utils";
import { createGoal, updateGoal } from "@/server/actions/goals";
import { HORIZON_LABELS, PROGRESS_MODES } from "@/lib/goals/labels";

export type GoalValues = {
  id: string;
  title: string;
  description: string | null;
  why: string | null;
  category: string;
  horizon: string;
  status: string;
  progress_mode: string;
  metric_unit: string | null;
  metric_start: number | null;
  metric_target: number | null;
  metric_current: number | null;
  manual_progress: number | null;
  parent_goal_id: string | null;
  start_date: string | null;
  target_date: string | null;
};


/** Create or edit a goal in a dialog. */
export function GoalDialog({ goal, parents }: { goal?: GoalValues; parents: { id: string; title: string }[] }) {
  const [open, setOpen] = React.useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {goal ? (
          <Button variant="secondary" size="sm">
            <Pencil /> Edit
          </Button>
        ) : (
          <Button variant="primary">
            <Plus /> New goal
          </Button>
        )}
      </DialogTrigger>
      <DialogContent title={goal ? "Edit goal" : "New goal"} className="max-w-xl">
        <GoalForm goal={goal} parents={parents.filter((p) => p.id !== goal?.id)} onDone={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

function GoalForm({ goal, parents, onDone }: { goal?: GoalValues; parents: { id: string; title: string }[]; onDone: () => void }) {
  const [state, formAction, pending] = useActionState(goal ? updateGoal : createGoal, initialActionState);
  const [mode, setMode] = React.useState(goal?.progress_mode ?? "milestones");
  const e = state.fieldErrors ?? {};
  React.useEffect(() => {
    if (state.ok) {
      if (state.message) toast.success(state.message);
      onDone();
    }
  }, [state, onDone]);

  return (
    <form action={formAction} onSubmit={keepValuesOnSubmit(formAction)} className="grid max-h-[72vh] gap-4 overflow-y-auto px-5 pb-5 pt-4" noValidate>
      {goal && <input type="hidden" name="id" value={goal.id} />}
      <Field label="Goal" htmlFor="goal-title" errors={e.title}>
        <Input id="goal-title" name="title" defaultValue={goal?.title} required autoFocus aria-invalid={!!e.title} placeholder="e.g. Land a backend internship" />
      </Field>
      <Field label="Why it matters" htmlFor="goal-why" errors={e.why} hint="Shown on the goal to remind you on hard days.">
        <Textarea id="goal-why" name="why" defaultValue={goal?.why ?? ""} rows={2} className="min-h-16" />
      </Field>
      <Field label="Details" htmlFor="goal-description" errors={e.description}>
        <Textarea id="goal-description" name="description" defaultValue={goal?.description ?? ""} rows={2} className="min-h-16" />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Area" htmlFor="goal-category" errors={e.category}>
          <Select id="goal-category" name="category" defaultValue={goal?.category ?? "personal"}>
            {AREAS.map((a) => (
              <option key={a} value={a}>
                {AREA_LABELS[a]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Horizon" htmlFor="goal-horizon" errors={e.horizon}>
          <Select id="goal-horizon" name="horizon" defaultValue={goal?.horizon ?? "medium"}>
            {Object.entries(HORIZON_LABELS).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      {goal && <input type="hidden" name="status" value={goal.status} />}

      <fieldset className="grid gap-2">
        <legend className="mb-1 text-[13px] font-medium text-ink-2">Measure progress by</legend>
        <div className="grid grid-cols-2 gap-2">
          {PROGRESS_MODES.map((m) => (
            <label
              key={m.value}
              className={cn(
                "flex cursor-pointer flex-col gap-0.5 rounded-[var(--radius-control)] border px-3 py-2 text-[13px] transition-colors",
                mode === m.value ? "border-brass/60 bg-brass/5 text-ink-1" : "border-line text-ink-2 hover:border-ink-4",
              )}
            >
              <span className="flex items-center gap-2">
                <input type="radio" name="progress_mode" value={m.value} checked={mode === m.value} onChange={() => setMode(m.value)} className="accent-[var(--color-brass)]" />
                {m.label}
              </span>
              <span className="text-[12px] leading-snug text-ink-3">{m.hint}</span>
            </label>
          ))}
        </div>
      </fieldset>

      {/* Hidden rather than removed, so switching mode doesn't discard numbers already entered. */}
      <div hidden={mode !== "metric"}>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Field label="Unit" htmlFor="goal-unit" errors={e.metric_unit}>
            <Input id="goal-unit" name="metric_unit" defaultValue={goal?.metric_unit ?? ""} placeholder="km, ₹, books" maxLength={32} />
          </Field>
          <Field label="Start" htmlFor="goal-start-value" errors={e.metric_start}>
            <Input id="goal-start-value" name="metric_start" type="number" step="any" defaultValue={goal?.metric_start ?? ""} placeholder="0" />
          </Field>
          <Field label="Target" htmlFor="goal-target-value" errors={e.metric_target}>
            <Input id="goal-target-value" name="metric_target" type="number" step="any" defaultValue={goal?.metric_target ?? ""} aria-invalid={!!e.metric_target} />
          </Field>
          <Field label="Now" htmlFor="goal-current-value" errors={e.metric_current}>
            <Input id="goal-current-value" name="metric_current" type="number" step="any" defaultValue={goal?.metric_current ?? ""} />
          </Field>
        </div>
      </div>
      <div hidden={mode !== "manual"}>
        <Field label="Progress so far (%)" htmlFor="goal-manual" errors={e.manual_progress}>
          <Input id="goal-manual" name="manual_progress" type="number" min={0} max={100} step={1} defaultValue={goal?.manual_progress ?? ""} className="w-32" />
        </Field>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Field label="Start date" htmlFor="goal-start" errors={e.start_date}>
          <Input id="goal-start" name="start_date" type="date" defaultValue={goal?.start_date ?? ""} />
        </Field>
        <Field label="Target date" htmlFor="goal-target" errors={e.target_date}>
          <Input id="goal-target" name="target_date" type="date" defaultValue={goal?.target_date ?? ""} aria-invalid={!!e.target_date} />
        </Field>
      </div>
      {parents.length > 0 && (
        <Field label="Part of a bigger goal" htmlFor="goal-parent" errors={e.parent_goal_id}>
          <Select id="goal-parent" name="parent_goal_id" defaultValue={goal?.parent_goal_id ?? ""} aria-invalid={!!e.parent_goal_id}>
            <option value="">None</option>
            {parents.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </Select>
        </Field>
      )}
      <div className="flex items-center justify-between gap-3 pt-1">
        <p role="status" className={cn("text-[13px]", state.message && !state.ok ? "text-signal" : "text-transparent")}>
          {state.message && !state.ok ? state.message : "."}
        </p>
        <Button type="submit" variant="primary" disabled={pending}>
          {pending ? "Saving…" : goal ? "Save" : "Create goal"}
        </Button>
      </div>
    </form>
  );
}
