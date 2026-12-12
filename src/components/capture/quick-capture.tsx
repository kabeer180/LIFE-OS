"use client";

import * as React from "react";
import { useActionState } from "react";
import { Tabs } from "radix-ui";
import { toast } from "sonner";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Field, FieldError, Input, Label, Select, Textarea } from "@/components/ui/field";
import { ReminderSelect, RepeatPicker } from "@/components/forms/repeat-picker";
import { EVENT_CATEGORIES } from "@/lib/calendar/categories";
import { parseTaskInput, type CaptureToken } from "@/lib/capture/parse";
import { ChevronDown, X } from "lucide-react";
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
  const { captureOpen, setCaptureOpen, captureKind, openCapture, captureDefaults } = useShell();
  const [formKey, setFormKey] = React.useState(0);
  // Forms restart when a page opens capture with different pre-filled values.
  const presetKey = JSON.stringify(captureDefaults);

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
        <Tabs.Root value={captureKind} onValueChange={(v) => openCapture(v as CaptureKind, captureDefaults)} className="px-5 pb-5 pt-4">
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
            <TaskForm key={`task-${formKey}-${presetKey}`} projects={projects} today={today} onDone={done} />
          </Tabs.Content>
          <Tabs.Content value="event" className="focus:outline-none">
            <EventForm key={`event-${formKey}-${presetKey}`} today={today} onDone={done} />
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

const TOKEN_TONE: Record<CaptureToken["kind"], string> = {
  date: "border-sky/40 text-sky",
  time: "border-sky/40 text-sky",
  priority: "border-brass/50 text-brass",
  tag: "border-iris/40 text-iris",
  project: "border-lume/40 text-lume",
  recurrence: "border-sky/40 text-sky",
  estimate: "border-line-strong text-ink-2",
};

type Overrides = Partial<Record<"due_date" | "due_time" | "priority" | "project_id" | "estimate_minutes" | "recurrence_rule" | "tags", string>>;

function TaskForm({ projects, today, onDone }: { projects: Project[]; today: string; onDone: (m?: string) => void }) {
  const { captureDefaults } = useShell();
  const { state, formAction, pending } = useCaptureAction(createTask, onDone);
  const [text, setText] = React.useState("");
  const [ignore, setIgnore] = React.useState<Set<string>>(() => new Set());
  const [overrides, setOverrides] = React.useState<Overrides>(() => ({
    ...(captureDefaults.project_id ? { project_id: captureDefaults.project_id } : {}),
    ...(captureDefaults.date ? { due_date: captureDefaults.date } : {}),
  }));
  const [more, setMore] = React.useState(false);
  const e = state.fieldErrors ?? {};

  const parsed = React.useMemo(() => parseTaskInput(text, { today, projects, ignore }), [text, today, projects, ignore]);
  const set = (field: keyof Overrides) => (ev: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setOverrides((o) => ({ ...o, [field]: ev.target.value }));
  const pick = (field: keyof Overrides, fromParse: string | null, fallback: string) =>
    overrides[field] !== undefined ? overrides[field]! : (fromParse ?? fallback);

  const dueDate = pick("due_date", parsed.due_date, today);
  const dueTime = pick("due_time", parsed.due_time, "");
  const priority = pick("priority", parsed.priority != null ? String(parsed.priority) : null, "2");
  const projectId = pick("project_id", parsed.project?.id ?? null, "");
  const estimate = pick("estimate_minutes", parsed.estimate_minutes != null ? String(parsed.estimate_minutes) : null, "");
  const rule = overrides.recurrence_rule !== undefined ? overrides.recurrence_rule || null : parsed.recurrence;
  const tags = pick("tags", parsed.tags.length ? parsed.tags.join(", ") : null, "");
  const title = parsed.title || (parsed.tokens.length ? "" : text.trim());
  const estimateOptions = [15, 30, 45, 60, 90, 120, 180, 240];
  const showMore = more || !!rule || !!e.recurrence_rule || !!e.remind || !!e.tags || !!e.notes;

  return (
    <form action={formAction} onSubmit={keepValuesOnSubmit(formAction)} className="grid gap-4" noValidate>
      <input type="hidden" name="title" value={title} />
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="task-title">Task</Label>
        <Input
          id="task-title"
          autoFocus
          required
          value={text}
          onChange={(ev) => setText(ev.target.value)}
          placeholder="e.g. Gym tomorrow 7am p2 #health every mon wed fri"
          aria-invalid={!!e.title}
          aria-describedby="task-title-help"
          autoComplete="off"
        />
        {parsed.tokens.length > 0 ? (
          <div id="task-title-help" className="flex flex-wrap items-center gap-1.5 pt-0.5" aria-live="polite">
            <span className="text-[12px] text-ink-4">Understood:</span>
            {parsed.tokens.map((t) => (
              <span key={t.key} className={cn("inline-flex h-6 items-center gap-1 rounded-full border bg-canvas pl-2 pr-1 text-[12px]", TOKEN_TONE[t.kind])}>
                {t.label}
                <button
                  type="button"
                  onClick={() => setIgnore((s) => new Set(s).add(t.key))}
                  className="grid size-4 place-items-center rounded-full text-ink-3 hover:bg-surface-3 hover:text-ink-1"
                  aria-label={`Keep “${t.text}” as part of the title`}
                >
                  <X className="size-3" />
                </button>
              </span>
            ))}
            {title && <span className="truncate text-[12px] text-ink-3">Title: {title}</span>}
          </div>
        ) : (
          <p id="task-title-help" className="text-[12px] text-ink-4">
            Type dates, times, p1–p4, #tags, +project, ~30m or “every monday”; they fill the fields below.
          </p>
        )}
        <FieldError id="task-title-error" errors={e.title} />
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Field label="Due date" htmlFor="task-due" errors={e.due_date} className="col-span-1 sm:col-span-2">
          <Input id="task-due" name="due_date" type="date" value={dueDate} onChange={set("due_date")} />
        </Field>
        <Field label="Due time" htmlFor="task-time" errors={e.due_time}>
          <Input id="task-time" name="due_time" type="time" value={dueTime} onChange={set("due_time")} aria-invalid={!!e.due_time} />
        </Field>
        <Field label="Estimate" htmlFor="task-estimate" errors={e.estimate_minutes}>
          <Select id="task-estimate" name="estimate_minutes" value={estimate} onChange={set("estimate_minutes")}>
            <option value="">None</option>
            {estimate && !estimateOptions.includes(Number(estimate)) && <option value={estimate}>{estimate} min</option>}
            {estimateOptions.map((m) => (
              <option key={m} value={m}>
                {m < 60 ? `${m} min` : `${m / 60} h`}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Priority" htmlFor="task-priority" errors={e.priority}>
          <Select id="task-priority" name="priority" value={priority} onChange={set("priority")}>
            <option value="4">Urgent</option>
            <option value="3">High</option>
            <option value="2">Medium</option>
            <option value="1">Low</option>
          </Select>
        </Field>
        <Field label="Project" htmlFor="task-project" errors={e.project_id}>
          <Select id="task-project" name="project_id" value={projectId} onChange={set("project_id")} disabled={projects.length === 0}>
            <option value="">{projects.length ? "No project" : "No projects yet"}</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      {captureDefaults.goal_id && <input type="hidden" name="goal_id" value={captureDefaults.goal_id} />}
      {!showMore ? (
        <>
          <input type="hidden" name="recurrence_rule" value="" />
          <input type="hidden" name="tags" value={tags} />
          <button type="button" onClick={() => setMore(true)} className="flex w-fit items-center gap-1 text-[13px] text-ink-3 hover:text-ink-1">
            <ChevronDown className="size-3.5" /> Repeat, reminder, tags and notes
          </button>
        </>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="task-repeat">Repeat</Label>
              <RepeatPicker
                id="task-repeat"
                value={rule}
                onChange={(r) => setOverrides((o) => ({ ...o, recurrence_rule: r ?? "" }))}
                anchor={dueDate || null}
                allowFromCompletion
                error={e.recurrence_rule}
              />
            </div>
            <Field label="Reminder" htmlFor="task-remind" errors={e.remind} hint={dueTime ? undefined : "Without a time, reminders count from your day start."}>
              <ReminderSelect id="task-remind" disabled={!dueDate} error={e.remind} />
            </Field>
          </div>
          <Field label="Tags" htmlFor="task-tags" errors={e.tags} hint="Comma-separated">
            <Input id="task-tags" name="tags" value={tags} onChange={set("tags")} placeholder="health, study" />
          </Field>
          <Field label="Notes" htmlFor="task-notes" errors={e.notes}>
            <Textarea id="task-notes" name="notes" rows={2} className="min-h-16" placeholder="Optional details" />
          </Field>
        </>
      )}
      <FormFooter pending={pending} label="Add task" message={state.message && !state.ok ? state.message : undefined} />
    </form>
  );
}

function EventForm({ today, onDone }: { today: string; onDone: (m?: string) => void }) {
  const { captureDefaults } = useShell();
  const { state, formAction, pending } = useCaptureAction(createEvent, onDone);
  const [allDay, setAllDay] = React.useState(false);
  const [date, setDate] = React.useState(captureDefaults.date ?? today);
  const [more, setMore] = React.useState(false);
  const e = state.fieldErrors ?? {};
  const showMore = more || !!e.recurrence_rule || !!e.remind || !!e.description || !!e.end_date;
  return (
    <form action={formAction} onSubmit={keepValuesOnSubmit(formAction)} className="grid gap-4" noValidate>
      <Field label="Event" htmlFor="event-title" errors={e.title}>
        <Input id="event-title" name="title" autoFocus required placeholder="e.g. Operating Systems lecture" aria-invalid={!!e.title} />
      </Field>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Field label={allDay ? "First day" : "Date"} htmlFor="event-date" errors={e.date} className="col-span-2">
          <Input id="event-date" name="date" type="date" value={date} onChange={(ev) => setDate(ev.target.value)} required />
        </Field>
        {allDay ? (
          <Field label="Last day" htmlFor="event-end-date" errors={e.end_date} className="col-span-2">
            <Input id="event-end-date" name="end_date" type="date" min={date} placeholder="Same day" />
          </Field>
        ) : (
          <>
            <Field label="Starts" htmlFor="event-start" errors={e.start_time}>
              <Input id="event-start" name="start_time" type="time" defaultValue={captureDefaults.start_time} aria-invalid={!!e.start_time} />
            </Field>
            <Field label="Ends" htmlFor="event-end" errors={e.end_time}>
              <Input id="event-end" name="end_time" type="time" defaultValue={captureDefaults.end_time} aria-invalid={!!e.end_time} />
            </Field>
          </>
        )}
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
            {EVENT_CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Location" htmlFor="event-location" errors={e.location}>
          <Input id="event-location" name="location" placeholder="Optional" />
        </Field>
      </div>
      {!showMore ? (
        <button type="button" onClick={() => setMore(true)} className="flex w-fit items-center gap-1 text-[13px] text-ink-3 hover:text-ink-1">
          <ChevronDown className="size-3.5" /> Repeat, reminder and description
        </button>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="event-repeat">Repeat</Label>
              <RepeatPicker id="event-repeat" anchor={date} error={e.recurrence_rule} />
            </div>
            <Field label="Reminder" htmlFor="event-remind" errors={e.remind} hint="Only for events that don't repeat.">
              <ReminderSelect id="event-remind" error={e.remind} />
            </Field>
          </div>
          <Field label="Description" htmlFor="event-description" errors={e.description}>
            <Textarea id="event-description" name="description" rows={2} className="min-h-16" placeholder="Optional" />
          </Field>
        </>
      )}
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
