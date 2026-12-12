"use client";

import * as React from "react";
import { useActionState } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { ColorPicker } from "@/components/forms/color-picker";
import { keepValuesOnSubmit } from "@/lib/hooks/keep-values-on-submit";
import { initialActionState } from "@/lib/validation/schemas";
import { cn } from "@/lib/utils";
import { createHabit, updateHabit } from "@/server/actions/habits";

export type HabitValues = {
  id: string;
  name: string;
  description: string | null;
  cadence: string;
  target_count: number;
  weekdays: number[];
  goal_id: string | null;
  color: string | null;
  reminder_time: string | null;
};

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** The trigger for creating a habit. Editing opens the same form from a habit's menu. */
export function NewHabitButton({ goals, weekStartsOn }: { goals: { id: string; title: string }[]; weekStartsOn: number }) {
  const [open, setOpen] = React.useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="primary">
          <Plus /> New habit
        </Button>
      </DialogTrigger>
      <DialogContent title="New habit" className="max-w-lg">
        <HabitForm goals={goals} weekStartsOn={weekStartsOn} onDone={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

export function EditHabitDialog({
  habit,
  goals,
  weekStartsOn,
  open,
  onOpenChange,
}: {
  habit: HabitValues;
  goals: { id: string; title: string }[];
  weekStartsOn: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Edit habit" className="max-w-lg">
        <HabitForm habit={habit} goals={goals} weekStartsOn={weekStartsOn} onDone={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

function HabitForm({
  habit,
  goals,
  weekStartsOn,
  onDone,
}: {
  habit?: HabitValues;
  goals: { id: string; title: string }[];
  weekStartsOn: number;
  onDone: () => void;
}) {
  const [state, formAction, pending] = useActionState(habit ? updateHabit : createHabit, initialActionState);
  const [cadence, setCadence] = React.useState(habit?.cadence ?? "daily");
  const e = state.fieldErrors ?? {};
  React.useEffect(() => {
    if (state.ok) {
      if (state.message) toast.success(state.message);
      onDone();
    }
  }, [state, onDone]);
  const order = Array.from({ length: 7 }, (_, i) => (weekStartsOn + i) % 7);
  const selected = new Set(habit?.weekdays ?? []);

  return (
    <form action={formAction} onSubmit={keepValuesOnSubmit(formAction)} className="grid max-h-[72vh] gap-4 overflow-y-auto px-5 pb-5 pt-4" noValidate>
      {habit && <input type="hidden" name="id" value={habit.id} />}
      <Field label="Habit" htmlFor="habit-name" errors={e.name}>
        <Input id="habit-name" name="name" defaultValue={habit?.name} required autoFocus aria-invalid={!!e.name} placeholder="e.g. Read 20 pages" maxLength={120} />
      </Field>
      <Field label="Notes" htmlFor="habit-description" errors={e.description}>
        <Textarea id="habit-description" name="description" defaultValue={habit?.description ?? ""} rows={2} className="min-h-14" />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="How often" htmlFor="habit-cadence" errors={e.cadence}>
          <Select id="habit-cadence" name="cadence" value={cadence} onChange={(ev) => setCadence(ev.target.value)}>
            <option value="daily">Daily</option>
            <option value="weekly">Weekly</option>
          </Select>
        </Field>
        <Field label={cadence === "weekly" ? "Times a week" : "Times a day"} htmlFor="habit-target" errors={e.target_count}>
          <Input id="habit-target" name="target_count" type="number" min={1} max={50} step={1} defaultValue={habit?.target_count ?? 1} aria-invalid={!!e.target_count} />
        </Field>
      </div>
      {cadence === "daily" && (
        <fieldset>
          <legend className="mb-1.5 text-[13px] font-medium text-ink-2">On these days</legend>
          <div className="flex flex-wrap gap-1.5">
            {order.map((d) => (
              <label key={d} className="relative">
                <input type="checkbox" name="weekdays" value={d} defaultChecked={selected.has(d)} className="peer sr-only" />
                <span
                  className={cn(
                    "inline-flex h-8 w-11 cursor-pointer items-center justify-center rounded-[var(--radius-control)] border border-line text-[13px] text-ink-3 transition-colors",
                    "peer-checked:border-brass/60 peer-checked:bg-brass/10 peer-checked:text-ink-1 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-brass",
                  )}
                >
                  {WEEKDAYS[d]}
                </span>
              </label>
            ))}
          </div>
          <p className="mt-1.5 text-[12px] text-ink-4">Leave all unticked for every day. Days off don&apos;t break your streak.</p>
        </fieldset>
      )}
      <div className="grid grid-cols-2 gap-3">
        <Field label="Reminder" htmlFor="habit-reminder" errors={e.reminder_time} hint="An in-app reminder if it isn't done yet.">
          <Input id="habit-reminder" name="reminder_time" type="time" defaultValue={habit?.reminder_time?.slice(0, 5) ?? ""} />
        </Field>
        <Field label="Supports goal" htmlFor="habit-goal" errors={e.goal_id}>
          <Select id="habit-goal" name="goal_id" defaultValue={habit?.goal_id ?? ""}>
            <option value="">No goal</option>
            {goals.map((g) => (
              <option key={g.id} value={g.id}>
                {g.title}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <ColorPicker defaultValue={habit?.color} />
      <div className="flex items-center justify-between gap-3 pt-1">
        <p role="status" className={cn("text-[13px]", state.message && !state.ok ? "text-signal" : "text-transparent")}>
          {state.message && !state.ok ? state.message : "."}
        </p>
        <Button type="submit" variant="primary" disabled={pending}>
          {pending ? "Saving…" : habit ? "Save" : "Add habit"}
        </Button>
      </div>
    </form>
  );
}
