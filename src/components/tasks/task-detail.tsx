"use client";

import * as React from "react";
import { useActionState } from "react";
import Link from "next/link";
import { Check, CirclePlay, Plus, Timer, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input, Label, Select, Textarea } from "@/components/ui/field";
import { ReminderSelect, RepeatPicker } from "@/components/forms/repeat-picker";
import { TaskCheck } from "@/components/home/task-check";
import { keepValuesOnSubmit } from "@/lib/hooks/keep-values-on-submit";
import { initialActionState } from "@/lib/validation/schemas";
import { cn } from "@/lib/utils";
import {
  addChecklistItem,
  addSubtask,
  deleteChecklistItem,
  restoreChecklistItem,
  scheduleTaskBlock,
  setTaskStatus,
  updateChecklistItem,
  updateTask,
} from "@/server/actions/tasks";
import { startFocus } from "@/server/actions/focus";

export type EditableTask = {
  id: string;
  title: string;
  notes: string | null;
  status: string;
  priority: number;
  due_date: string | null;
  due_time: string | null;
  scheduled_date: string | null;
  estimate_minutes: number | null;
  project_id: string | null;
  goal_id: string | null;
  parent_task_id: string | null;
  tags: string[];
  recurrence_rule: string | null;
};

type Option = { id: string; name: string };

export function TaskEditForm({
  task,
  projects,
  goals,
  reminderOffset,
}: {
  task: EditableTask;
  projects: Option[];
  goals: Option[];
  reminderOffset: number | null;
}) {
  const [state, formAction, pending] = useActionState(updateTask, initialActionState);
  const [due, setDue] = React.useState(task.due_date ?? "");
  const [scheduled, setScheduled] = React.useState(task.scheduled_date ?? "");
  const e = state.fieldErrors ?? {};

  React.useEffect(() => {
    if (state.ok && state.message) toast.success(state.message);
  }, [state]);

  const estimateOptions = [5, 10, 15, 20, 30, 45, 60, 90, 120, 180, 240, 360, 480];
  return (
    <form action={formAction} onSubmit={keepValuesOnSubmit(formAction)} className="grid gap-4" noValidate>
      <input type="hidden" name="id" value={task.id} />
      {task.parent_task_id && <input type="hidden" name="parent_task_id" value={task.parent_task_id} />}
      {task.status !== "done" && task.status !== "cancelled" && <input type="hidden" name="status" value={task.status} />}
      <Field label="Title" htmlFor="edit-title" errors={e.title}>
        <Input id="edit-title" name="title" defaultValue={task.title} required aria-invalid={!!e.title} />
      </Field>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Field label="Due date" htmlFor="edit-due" errors={e.due_date}>
          <Input id="edit-due" name="due_date" type="date" value={due} onChange={(ev) => setDue(ev.target.value)} />
        </Field>
        <Field label="Due time" htmlFor="edit-time" errors={e.due_time}>
          <Input id="edit-time" name="due_time" type="time" defaultValue={task.due_time?.slice(0, 5) ?? ""} disabled={!due} aria-invalid={!!e.due_time} />
        </Field>
        <Field label="Planned for" htmlFor="edit-scheduled" errors={e.scheduled_date} hint="The day you'll work on it">
          <Input id="edit-scheduled" name="scheduled_date" type="date" value={scheduled} onChange={(ev) => setScheduled(ev.target.value)} />
        </Field>
        <Field label="Estimate" htmlFor="edit-estimate" errors={e.estimate_minutes}>
          <Select id="edit-estimate" name="estimate_minutes" defaultValue={task.estimate_minutes ?? ""}>
            <option value="">None</option>
            {task.estimate_minutes && !estimateOptions.includes(task.estimate_minutes) && (
              <option value={task.estimate_minutes}>{task.estimate_minutes} min</option>
            )}
            {estimateOptions.map((m) => (
              <option key={m} value={m}>
                {m < 60 ? `${m} min` : `${m / 60} h`}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Field label="Priority" htmlFor="edit-priority" errors={e.priority}>
          <Select id="edit-priority" name="priority" defaultValue={String(task.priority)}>
            <option value="4">Urgent</option>
            <option value="3">High</option>
            <option value="2">Medium</option>
            <option value="1">Low</option>
          </Select>
        </Field>
        <Field label="Project" htmlFor="edit-project" errors={e.project_id}>
          <Select id="edit-project" name="project_id" defaultValue={task.project_id ?? ""}>
            <option value="">No project</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Goal" htmlFor="edit-goal" errors={e.goal_id}>
          <Select id="edit-goal" name="goal_id" defaultValue={task.goal_id ?? ""}>
            <option value="">No goal</option>
            {goals.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="edit-repeat">Repeat</Label>
          <RepeatPicker id="edit-repeat" defaultValue={task.recurrence_rule} anchor={due || scheduled || null} allowFromCompletion error={e.recurrence_rule} />
        </div>
        <Field label="Reminder" htmlFor="edit-remind" errors={e.remind} hint={due ? undefined : "Set a due date to get a reminder."}>
          <ReminderSelect id="edit-remind" defaultValue={reminderOffset} disabled={!due} error={e.remind} />
        </Field>
      </div>
      <Field label="Tags" htmlFor="edit-tags" errors={e.tags} hint="Comma-separated">
        <Input id="edit-tags" name="tags" defaultValue={task.tags.join(", ")} />
      </Field>
      <Field label="Notes" htmlFor="edit-notes" errors={e.notes}>
        <Textarea id="edit-notes" name="notes" defaultValue={task.notes ?? ""} rows={4} />
      </Field>
      <div className="flex items-center justify-between gap-3">
        <p role="status" className={cn("text-[13px]", state.message && !state.ok ? "text-signal" : "text-transparent")}>
          {state.message && !state.ok ? state.message : "."}
        </p>
        <Button type="submit" variant="primary" disabled={pending}>
          {pending ? "Saving…" : "Save changes"}
        </Button>
      </div>
    </form>
  );
}

export function TaskStatusActions({ id, status, title }: { id: string; status: string; title: string }) {
  const [pending, start] = React.useTransition();
  const run = (fn: () => Promise<{ ok: boolean; message?: string }>) =>
    start(async () => {
      const r = await fn();
      if (r.ok) {
        if (r.message) toast.success(r.message);
      } else toast.error(r.message ?? "Something went wrong.");
    });

  return (
    <div className="flex flex-wrap items-center gap-2">
      {status !== "done" ? (
        <Button variant="primary" size="sm" disabled={pending} onClick={() => run(() => setTaskStatus({ id, status: "done" }))}>
          <Check /> Mark done
        </Button>
      ) : (
        <Button variant="secondary" size="sm" disabled={pending} onClick={() => run(() => setTaskStatus({ id, status: "todo" }))}>
          Reopen
        </Button>
      )}
      {status === "todo" && (
        <Button variant="secondary" size="sm" disabled={pending} onClick={() => run(() => setTaskStatus({ id, status: "in_progress" }))}>
          Start working
        </Button>
      )}
      {status === "in_progress" && (
        <Button variant="secondary" size="sm" disabled={pending} onClick={() => run(() => setTaskStatus({ id, status: "todo" }))}>
          Back to to-do
        </Button>
      )}
      {status !== "done" && (
        <Button variant="ghost" size="sm" disabled={pending} onClick={() => run(() => startFocus({ taskId: id, category: "deep_work" }))} aria-label={`Start a focus timer on “${title}”`}>
          <CirclePlay /> Focus timer
        </Button>
      )}
    </div>
  );
}

export function SubtaskList({
  parentId,
  subtasks,
}: {
  parentId: string;
  subtasks: { id: string; title: string; status: string }[];
}) {
  const [title, setTitle] = React.useState("");
  const [pending, start] = React.useTransition();
  const add = (ev: React.FormEvent) => {
    ev.preventDefault();
    const value = title.trim();
    if (!value) return;
    start(async () => {
      const r = await addSubtask({ parentId, title: value });
      if (r.ok) setTitle("");
      else toast.error(r.message);
    });
  };
  return (
    <div className="flex flex-col gap-2">
      {subtasks.length > 0 && (
        <ul className="divide-y divide-line rounded-[var(--radius-control)] border border-line">
          {subtasks.map((s) => (
            <li key={s.id} className="flex items-center gap-3 px-3 py-2">
              <TaskCheck id={s.id} title={s.title} done={s.status === "done"} size="sm" />
              <Link href={`/tasks/${s.id}`} className={cn("min-w-0 flex-1 truncate text-sm hover:underline", s.status === "done" ? "text-ink-3 line-through" : "text-ink-1")}>
                {s.title}
              </Link>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={add} className="flex gap-2">
        <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Add a subtask" aria-label="New subtask" maxLength={500} />
        <Button type="submit" variant="secondary" disabled={pending || !title.trim()} aria-label="Add subtask">
          <Plus />
        </Button>
      </form>
    </div>
  );
}

type ChecklistItem = { id: string; content: string; is_done: boolean };

export function Checklist({ taskId, items }: { taskId: string; items: ChecklistItem[] }) {
  const [optimistic, update] = React.useOptimistic(items, (state, change: { id: string; is_done?: boolean; removed?: boolean }) =>
    change.removed ? state.filter((i) => i.id !== change.id) : state.map((i) => (i.id === change.id ? { ...i, is_done: change.is_done ?? i.is_done } : i)),
  );
  const [content, setContent] = React.useState("");
  const [pending, start] = React.useTransition();
  const done = optimistic.filter((i) => i.is_done).length;

  return (
    <div className="flex flex-col gap-2">
      {optimistic.length > 0 && (
        <>
          <div className="h-1 overflow-hidden rounded-full bg-surface-3" aria-hidden>
            <div className="h-full bg-lume transition-[width]" style={{ width: `${(done / optimistic.length) * 100}%` }} />
          </div>
          <ul className="flex flex-col">
            {optimistic.map((item) => (
              <li key={item.id} className="group flex items-center gap-2.5 py-1">
                <input
                  type="checkbox"
                  checked={item.is_done}
                  aria-label={item.content}
                  onChange={(e) =>
                    start(async () => {
                      update({ id: item.id, is_done: e.target.checked });
                      const r = await updateChecklistItem({ id: item.id, is_done: e.target.checked });
                      if (!r.ok) toast.error(r.message);
                    })
                  }
                  className="size-4 shrink-0 accent-[var(--color-lume)]"
                />
                <span className={cn("min-w-0 flex-1 text-sm", item.is_done ? "text-ink-3 line-through" : "text-ink-1")}>{item.content}</span>
                <button
                  type="button"
                  onClick={() =>
                    start(async () => {
                      update({ id: item.id, removed: true });
                      const r = await deleteChecklistItem({ id: item.id });
                      if (!r.ok) {
                        toast.error(r.message);
                        return;
                      }
                      const undo = r.undo;
                      toast.success(r.message, {
                        action: undo
                          ? {
                              label: "Undo",
                              onClick: async () => {
                                const back = await restoreChecklistItem(undo);
                                if (!back.ok) toast.error(back.message);
                              },
                            }
                          : undefined,
                      });
                    })
                  }
                  className="grid size-6 place-items-center rounded text-ink-4 opacity-100 hover:bg-surface-2 hover:text-signal sm:opacity-0 sm:group-hover:opacity-100 sm:focus:opacity-100"
                  aria-label={`Remove “${item.content}”`}
                >
                  <X className="size-3.5" />
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      <form
        onSubmit={(ev) => {
          ev.preventDefault();
          const value = content.trim();
          if (!value) return;
          start(async () => {
            const r = await addChecklistItem({ taskId, content: value });
            if (r.ok) setContent("");
            else toast.error(r.message);
          });
        }}
        className="flex gap-2"
      >
        <Input value={content} onChange={(e) => setContent(e.target.value)} placeholder="Add a step" aria-label="New checklist step" maxLength={500} />
        <Button type="submit" variant="secondary" disabled={pending || !content.trim()} aria-label="Add step">
          <Plus />
        </Button>
      </form>
    </div>
  );
}

export function BlockTimeForm({ taskId, defaultDate, defaultMinutes }: { taskId: string; defaultDate: string; defaultMinutes: number }) {
  const [pending, start] = React.useTransition();
  return (
    <form
      className="flex flex-wrap items-end gap-2"
      onSubmit={(ev) => {
        ev.preventDefault();
        const fd = new FormData(ev.currentTarget);
        start(async () => {
          const r = await scheduleTaskBlock({
            taskId,
            date: String(fd.get("date")),
            start: String(fd.get("start")).slice(0, 5),
            minutes: Number(fd.get("minutes")),
          });
          if (r.ok) toast.success(r.message);
          else toast.error(r.message);
        });
      }}
    >
      <div className="flex flex-col gap-1">
        <Label htmlFor="block-date" className="text-[12px] text-ink-3">
          Day
        </Label>
        <Input id="block-date" name="date" type="date" required defaultValue={defaultDate} className="h-8 w-38" />
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="block-start" className="text-[12px] text-ink-3">
          From
        </Label>
        <Input id="block-start" name="start" type="time" required defaultValue="09:00" className="h-8 w-28" />
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="block-minutes" className="text-[12px] text-ink-3">
          For
        </Label>
        <Select id="block-minutes" name="minutes" defaultValue={String(defaultMinutes)} className="h-8 w-28">
          {[15, 30, 45, 60, 90, 120, 180, 240].map((m) => (
            <option key={m} value={m}>
              {m < 60 ? `${m} min` : `${m / 60} h`}
            </option>
          ))}
        </Select>
      </div>
      <Button type="submit" size="sm" variant="secondary" disabled={pending}>
        <Timer /> Block time
      </Button>
    </form>
  );
}
