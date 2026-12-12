"use client";

import * as React from "react";
import { useActionState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Field, Input, Label, Select, Textarea } from "@/components/ui/field";
import { ReminderSelect, RepeatPicker } from "@/components/forms/repeat-picker";
import { toastDeleted } from "@/components/common/delete-button";
import { EVENT_CATEGORIES } from "@/lib/calendar/categories";
import { keepValuesOnSubmit } from "@/lib/hooks/keep-values-on-submit";
import { initialActionState } from "@/lib/validation/schemas";
import { addDays } from "@/lib/time/zone";
import { cn } from "@/lib/utils";
import { deleteEvent, updateEvent } from "@/server/actions/events";
import type { CalendarItem } from "./calendar-view";

type Scope = "this" | "following" | "all";

function hhmm(min: number) {
  const m = Math.max(0, Math.min(24 * 60 - 1, min));
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

/** Edit or delete one event. Repeating events ask which dates the change applies to. */
export function EventDialog({ item, timeZone, onClose }: { item: CalendarItem | null; timeZone: string; onClose: () => void }) {
  return (
    <Dialog open={!!item} onOpenChange={(open) => !open && onClose()}>
      {item && (
        <DialogContent title="Edit event" description={item.recurring ? "This event repeats." : undefined} className="max-w-xl">
          <EventEditForm key={item.key} item={item} timeZone={timeZone} onDone={onClose} />
        </DialogContent>
      )}
    </Dialog>
  );
}

function EventEditForm({ item, onDone }: { item: CalendarItem; timeZone: string; onDone: () => void }) {
  const [state, formAction, pending] = useActionState(updateEvent, initialActionState);
  const [scope, setScope] = React.useState<Scope>(item.recurring ? "this" : "all");
  const [allDay, setAllDay] = React.useState(item.allDay);
  const [date, setDate] = React.useState(item.date);
  const [deleting, startDelete] = React.useTransition();
  const e = state.fieldErrors ?? {};
  const spanDays = Math.max(1, Math.round((item.end - item.start) / 86_400_000));
  const endTime = item.endMin >= 24 * 60 ? "23:59" : hhmm(item.endMin);

  React.useEffect(() => {
    if (state.ok) {
      if (state.message) toast.success(state.message);
      onDone();
    }
  }, [state, onDone]);

  const remove = (s: Scope) =>
    startDelete(async () => {
      const r = await deleteEvent({ id: item.id, scope: s, occurrenceDate: item.date });
      toastDeleted("event", r);
      if (r.ok) onDone();
    });

  return (
    <form action={formAction} onSubmit={keepValuesOnSubmit(formAction)} className="grid gap-4 px-5 pb-5 pt-4" noValidate>
      <input type="hidden" name="id" value={item.id} />
      <input type="hidden" name="occurrence_date" value={item.date} />
      <input type="hidden" name="scope" value={scope} />
      {item.taskId && <input type="hidden" name="task_id" value={item.taskId} />}

      {item.recurring && (
        <fieldset className="flex flex-col gap-1.5">
          <legend className="mb-1 text-[13px] font-medium text-ink-2">Apply changes to</legend>
          <div className="inline-flex flex-wrap rounded-[var(--radius-control)] border border-line bg-canvas p-0.5">
            {(
              [
                ["this", "This date"],
                ["following", "This and later"],
                ["all", "All dates"],
              ] as const
            ).map(([value, label]) => (
              <label
                key={value}
                className={cn(
                  "inline-flex h-8 cursor-pointer items-center rounded-[5px] px-3 text-sm transition-colors has-[:focus-visible]:ring-1 has-[:focus-visible]:ring-brass",
                  scope === value ? "bg-surface-3 text-ink-1" : "text-ink-3 hover:text-ink-1",
                )}
              >
                <input type="radio" name="scope-choice" value={value} checked={scope === value} onChange={() => setScope(value)} className="sr-only" />
                {label}
              </label>
            ))}
          </div>
        </fieldset>
      )}

      <Field label="Title" htmlFor="edit-event-title" errors={e.title}>
        <Input id="edit-event-title" name="title" defaultValue={item.title} required aria-invalid={!!e.title} />
      </Field>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Field label={allDay ? "First day" : "Date"} htmlFor="edit-event-date" errors={e.date} className="col-span-2">
          <Input id="edit-event-date" name="date" type="date" value={date} onChange={(ev) => setDate(ev.target.value)} required />
        </Field>
        {allDay ? (
          <Field label="Last day" htmlFor="edit-event-end-date" errors={e.end_date} className="col-span-2">
            <Input id="edit-event-end-date" name="end_date" type="date" min={date} defaultValue={item.allDay ? addDays(item.date, spanDays - 1) : ""} />
          </Field>
        ) : (
          <>
            <Field label="Starts" htmlFor="edit-event-start" errors={e.start_time}>
              <Input id="edit-event-start" name="start_time" type="time" defaultValue={item.allDay ? "09:00" : hhmm(item.startMin)} aria-invalid={!!e.start_time} />
            </Field>
            <Field label="Ends" htmlFor="edit-event-end" errors={e.end_time}>
              <Input id="edit-event-end" name="end_time" type="time" defaultValue={item.allDay ? "10:00" : endTime} aria-invalid={!!e.end_time} />
            </Field>
          </>
        )}
      </div>
      <label className="flex w-fit items-center gap-2 text-sm text-ink-2">
        <input type="checkbox" name="all_day" checked={allDay} onChange={(ev) => setAllDay(ev.target.checked)} className="size-4 accent-[var(--color-brass)]" />
        All-day
      </label>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Type" htmlFor="edit-event-category" errors={e.category}>
          <Select id="edit-event-category" name="category" defaultValue={item.category}>
            {EVENT_CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Location" htmlFor="edit-event-location" errors={e.location}>
          <Input id="edit-event-location" name="location" defaultValue={item.location ?? ""} />
        </Field>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {scope !== "this" ? (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="edit-event-repeat">Repeat</Label>
            <RepeatPicker id="edit-event-repeat" defaultValue={item.rule} anchor={date} error={e.recurrence_rule} />
          </div>
        ) : (
          <input type="hidden" name="recurrence_rule" value="" />
        )}
        {!item.recurring ? (
          <Field label="Reminder" htmlFor="edit-event-remind" errors={e.remind}>
            <ReminderSelect id="edit-event-remind" defaultValue={item.remindOffset} error={e.remind} />
          </Field>
        ) : scope === "this" ? (
          <Field label="Reminder" htmlFor="edit-event-remind" errors={e.remind} hint="Changing this date makes it a separate event, which can have a reminder.">
            <ReminderSelect id="edit-event-remind" error={e.remind} />
          </Field>
        ) : null}
      </div>
      <Field label="Description" htmlFor="edit-event-description" errors={e.description}>
        <Textarea id="edit-event-description" name="description" rows={2} className="min-h-16" defaultValue={item.description ?? ""} />
      </Field>
      {item.taskId && (
        <p className="text-[13px] text-ink-3">
          Time blocked for a task.{" "}
          <Link href={`/tasks/${item.taskId}`} className="text-ink-2 underline underline-offset-4 hover:text-ink-1">
            Open the task
          </Link>
        </p>
      )}

      <p role="status" className={cn("text-[13px]", state.message && !state.ok ? "text-signal" : "sr-only")}>
        {state.message && !state.ok ? state.message : ""}
      </p>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4">
        <div className="flex flex-wrap gap-1">
          {item.recurring ? (
            <>
              <Button type="button" variant="ghost" size="sm" disabled={deleting} onClick={() => remove("this")} className="text-ink-3 hover:text-signal">
                Delete this date
              </Button>
              <Button type="button" variant="ghost" size="sm" disabled={deleting} onClick={() => remove("following")} className="text-ink-3 hover:text-signal">
                Delete this and later
              </Button>
              <Button type="button" variant="ghost" size="sm" disabled={deleting} onClick={() => remove("all")} className="text-ink-3 hover:text-signal">
                Delete all
              </Button>
            </>
          ) : (
            <Button type="button" variant="ghost" size="sm" disabled={deleting} onClick={() => remove("all")} className="text-ink-3 hover:text-signal">
              Delete event
            </Button>
          )}
        </div>
        <Button type="submit" variant="primary" disabled={pending}>
          {pending ? "Saving…" : "Save"}
        </Button>
      </div>
    </form>
  );
}
