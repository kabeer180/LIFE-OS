"use client";

import * as React from "react";
import { useActionState } from "react";
import { Tabs } from "radix-ui";
import { toast } from "sonner";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { initialActionState, type ActionState } from "@/lib/validation/schemas";
import { createTask } from "@/server/actions/tasks";
import { createEvent } from "@/server/actions/events";
import { createNote } from "@/server/actions/notes";
import { cn } from "@/lib/utils";
import { useShell, type CaptureKind } from "@/components/shell/shell-context";
import { keepValuesOnSubmit } from "@/lib/hooks/keep-values-on-submit";

type Project = { id: string; name: string };

const TABS: { value: CaptureKind; label: string }[] = [
  { value: "task", label: "Task" },
  { value: "event", label: "Event" },
  { value: "note", label: "Note" },
];

export function QuickCapture({ projects, today }: { projects: Project[]; today: string }) {
  const { captureOpen, setCaptureOpen, captureKind, openCapture } = useShell();
  const [formKey, setFormKey] = React.useState(0);

  const done = React.useCallback(
    (message?: string) => {
      if (message) toast.success(message);
      setCaptureOpen(false);
      setFormKey((k) => k + 1);
    },
    [setCaptureOpen],
  );

  return (
    <Dialog open={captureOpen} onOpenChange={setCaptureOpen}>
      <DialogContent title="Capture" description="Saved straight to your LifeOS. Press C anywhere to open this." className="max-w-xl">
        <Tabs.Root value={captureKind} onValueChange={(v) => openCapture(v as CaptureKind)} className="px-5 pb-5 pt-4">
          <Tabs.List aria-label="What to capture" className="mb-4 inline-flex rounded-[var(--radius-control)] border border-line bg-canvas p-0.5">
            {TABS.map((t) => (
              <Tabs.Trigger
                key={t.value}
                value={t.value}
                className="h-8 rounded-[5px] px-4 text-sm text-ink-3 transition-colors hover:text-ink-1 data-[state=active]:bg-surface-3 data-[state=active]:text-ink-1"
              >
                {t.label}
              </Tabs.Trigger>
            ))}
          </Tabs.List>
          <Tabs.Content value="task" className="focus:outline-none">
            <TaskForm key={`task-${formKey}`} projects={projects} today={today} onDone={done} />
          </Tabs.Content>
          <Tabs.Content value="event" className="focus:outline-none">
            <EventForm key={`event-${formKey}`} today={today} onDone={done} />
          </Tabs.Content>
          <Tabs.Content value="note" className="focus:outline-none">
            <NoteForm key={`note-${formKey}`} onDone={done} />
          </Tabs.Content>
        </Tabs.Root>
      </DialogContent>
    </Dialog>
  );
}

function useCaptureAction(
  action: (prev: ActionState, fd: FormData) => Promise<ActionState>,
  onDone: (message?: string) => void,
) {
  const [state, formAction, pending] = useActionState(action, initialActionState);
  React.useEffect(() => {
    if (state.ok) onDone(state.message);
  }, [state, onDone]);
  return { state, formAction, pending };
}

function FormFooter({ pending, label, message }: { pending: boolean; label: string; message?: string }) {
  return (
    <div className="flex items-center justify-between gap-3 pt-2">
      <p role="status" className={cn("text-[13px]", message ? "text-signal" : "text-transparent")}>
        {message ?? "."}
      </p>
      <Button type="submit" variant="primary" disabled={pending}>
        {pending ? "Saving…" : label}
      </Button>
    </div>
  );
}

function TaskForm({ projects, today, onDone }: { projects: Project[]; today: string; onDone: (m?: string) => void }) {
  const { state, formAction, pending } = useCaptureAction(createTask, onDone);
  const e = state.fieldErrors ?? {};
  return (
    <form action={formAction} onSubmit={keepValuesOnSubmit(formAction)} className="grid gap-4" noValidate>
      <Field label="Task" htmlFor="task-title" errors={e.title}>
        <Input id="task-title" name="title" autoFocus required placeholder="e.g. Solve 3 graph problems" aria-invalid={!!e.title} />
      </Field>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Field label="Due date" htmlFor="task-due" errors={e.due_date} className="col-span-1 sm:col-span-2">
          <Input id="task-due" name="due_date" type="date" defaultValue={today} />
        </Field>
        <Field label="Due time" htmlFor="task-time" errors={e.due_time}>
          <Input id="task-time" name="due_time" type="time" aria-invalid={!!e.due_time} />
        </Field>
        <Field label="Estimate" htmlFor="task-estimate" errors={e.estimate_minutes}>
          <Select id="task-estimate" name="estimate_minutes" defaultValue="">
            <option value="">None</option>
            {[15, 30, 45, 60, 90, 120, 180, 240].map((m) => (
              <option key={m} value={m}>
                {m < 60 ? `${m} min` : `${m / 60} h`}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Priority" htmlFor="task-priority" errors={e.priority}>
          <Select id="task-priority" name="priority" defaultValue="2">
            <option value="4">Urgent</option>
            <option value="3">High</option>
            <option value="2">Medium</option>
            <option value="1">Low</option>
          </Select>
        </Field>
        <Field label="Project" htmlFor="task-project" errors={e.project_id}>
          <Select id="task-project" name="project_id" defaultValue="" disabled={projects.length === 0}>
            <option value="">{projects.length ? "No project" : "No projects yet"}</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <Field label="Notes" htmlFor="task-notes" errors={e.notes}>
        <Textarea id="task-notes" name="notes" rows={2} className="min-h-16" placeholder="Optional details" />
      </Field>
      <FormFooter pending={pending} label="Add task" message={state.message && !state.ok ? state.message : undefined} />
    </form>
  );
}

function EventForm({ today, onDone }: { today: string; onDone: (m?: string) => void }) {
  const { state, formAction, pending } = useCaptureAction(createEvent, onDone);
  const [allDay, setAllDay] = React.useState(false);
  const e = state.fieldErrors ?? {};
  return (
    <form action={formAction} onSubmit={keepValuesOnSubmit(formAction)} className="grid gap-4" noValidate>
      <Field label="Event" htmlFor="event-title" errors={e.title}>
        <Input id="event-title" name="title" autoFocus required placeholder="e.g. Operating Systems lecture" aria-invalid={!!e.title} />
      </Field>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Field label="Date" htmlFor="event-date" errors={e.date} className="col-span-2">
          <Input id="event-date" name="date" type="date" defaultValue={today} required />
        </Field>
        <Field label="Starts" htmlFor="event-start" errors={e.start_time}>
          <Input id="event-start" name="start_time" type="time" disabled={allDay} aria-invalid={!!e.start_time} />
        </Field>
        <Field label="Ends" htmlFor="event-end" errors={e.end_time}>
          <Input id="event-end" name="end_time" type="time" disabled={allDay} aria-invalid={!!e.end_time} />
        </Field>
      </div>
      <label className="flex w-fit items-center gap-2 text-sm text-ink-2">
        <input
          type="checkbox"
          name="all_day"
          checked={allDay}
          onChange={(ev) => setAllDay(ev.target.checked)}
          className="size-4 accent-[var(--color-brass)]"
        />
        All-day
      </label>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Type" htmlFor="event-category" errors={e.category}>
          <Select id="event-category" name="category" defaultValue="other">
            <option value="class">Class</option>
            <option value="exam">Exam</option>
            <option value="meeting">Meeting</option>
            <option value="focus">Focus block</option>
            <option value="workout">Workout</option>
            <option value="personal">Personal</option>
            <option value="deadline">Deadline</option>
            <option value="other">Other</option>
          </Select>
        </Field>
        <Field label="Location" htmlFor="event-location" errors={e.location}>
          <Input id="event-location" name="location" placeholder="Optional" />
        </Field>
      </div>
      <FormFooter pending={pending} label="Add event" message={state.message && !state.ok ? state.message : undefined} />
    </form>
  );
}

function NoteForm({ onDone }: { onDone: (m?: string) => void }) {
  const { state, formAction, pending } = useCaptureAction(createNote, onDone);
  const e = state.fieldErrors ?? {};
  return (
    <form action={formAction} onSubmit={keepValuesOnSubmit(formAction)} className="grid gap-4" noValidate>
      <div className="grid grid-cols-[1fr_auto] gap-3">
        <Field label="Title" htmlFor="note-title" errors={e.title}>
          <Input id="note-title" name="title" autoFocus required placeholder="e.g. How HNSW indexes work" aria-invalid={!!e.title} />
        </Field>
        <Field label="Kind" htmlFor="note-kind" errors={e.kind}>
          <Select id="note-kind" name="kind" defaultValue="note" className="w-32">
            <option value="note">Note</option>
            <option value="idea">Idea</option>
            <option value="link">Link</option>
            <option value="video">Video</option>
            <option value="research">Research</option>
            <option value="snippet">Snippet</option>
          </Select>
        </Field>
      </div>
      <Field label="Content" htmlFor="note-content" errors={e.content}>
        <Textarea id="note-content" name="content" rows={5} placeholder="Write in plain text or Markdown" />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Link" htmlFor="note-url" errors={e.url}>
          <Input id="note-url" name="url" type="url" placeholder="https://" aria-invalid={!!e.url} />
        </Field>
        <Field label="Tags" htmlFor="note-tags" errors={e.tags} hint="Comma-separated">
          <Input id="note-tags" name="tags" placeholder="ai, databases" />
        </Field>
      </div>
      <FormFooter pending={pending} label="Save note" message={state.message && !state.ok ? state.message : undefined} />
    </form>
  );
}
