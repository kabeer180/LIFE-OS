"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { AlertDialog } from "radix-ui";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { deleteTask, restoreTask, type TaskSnapshot } from "@/server/actions/tasks";
import { deleteEvent, undoEventDelete, type EventUndo } from "@/server/actions/events";
import { deleteNote } from "@/server/actions/notes";
import { deleteProject, deleteMilestone } from "@/server/actions/projects";
import { deleteGoal } from "@/server/actions/goals";
import { deleteHabit } from "@/server/actions/habits";
import type { ActionState } from "@/lib/validation/schemas";

type Kind = "task" | "event" | "note" | "project" | "goal" | "habit" | "milestone";

type DeleteResult = ActionState & { undo?: unknown };

const ACTIONS: Record<Kind, (input: { id: string }) => Promise<DeleteResult>> = {
  task: deleteTask,
  event: (input) => deleteEvent({ id: input.id, scope: "all" }),
  note: deleteNote,
  project: deleteProject,
  goal: deleteGoal,
  habit: deleteHabit,
  milestone: deleteMilestone,
};

const CONSEQUENCES: Record<Kind, string> = {
  task: "Its subtasks and checklist go with it. You can undo this for a few seconds.",
  event: "You can undo this for a few seconds.",
  note: "The deletion is recorded in your activity log.",
  project: "Its milestones are deleted. Its tasks are kept and lose the project link.",
  goal: "Its milestones and progress log are deleted. Linked tasks, projects and habits are kept.",
  habit: "Its whole history is deleted too. Archive it instead to keep the history.",
  milestone: "Tasks linked to it are kept.",
};

/** Runs the undo a delete returned, if that kind of record supports it. */
export async function undoDelete(kind: Kind, undo: unknown): Promise<ActionState> {
  if (kind === "task") return restoreTask(undo as TaskSnapshot);
  if (kind === "event") return undoEventDelete(undo as EventUndo);
  return { ok: false, message: "This can't be undone." };
}

/** Shows the result of a delete, with an Undo button when the server returned one. */
export function toastDeleted(kind: Kind, result: DeleteResult) {
  if (!result.ok) {
    toast.error(result.message ?? "Couldn't delete it.");
    return;
  }
  const undo = result.undo;
  toast.success(result.message ?? "Deleted.", {
    duration: undo ? 8000 : 4000,
    action: undo
      ? {
          label: "Undo",
          onClick: async () => {
            const r = await undoDelete(kind, undo);
            if (r.ok) toast.success(r.message ?? "Restored.");
            else toast.error(r.message ?? "Couldn't undo.");
          },
        }
      : undefined,
  });
}

/**
 * Delete with an explicit confirmation step. LifeOS never deletes data
 * silently; tasks and events can also be restored from the toast.
 */
export function DeleteButton({
  kind,
  id,
  title,
  redirectTo,
  label,
}: {
  kind: Kind;
  id: string;
  title: string;
  /** Where to go after deleting, for pages that show only this record. */
  redirectTo?: string;
  /** Shows a text button instead of an icon. */
  label?: string;
}) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [pending, start] = React.useTransition();
  const noun = kind;

  return (
    <AlertDialog.Root open={open} onOpenChange={setOpen}>
      <AlertDialog.Trigger asChild>
        {label ? (
          <Button variant="ghost" size="sm" className="text-ink-3 hover:text-signal">
            <Trash2 /> {label}
          </Button>
        ) : (
          <Button variant="ghost" size="icon-sm" aria-label={`Delete ${noun} “${title}”`} className="text-ink-4 hover:text-signal">
            <Trash2 />
          </Button>
        )}
      </AlertDialog.Trigger>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-50 bg-black/70 data-[state=open]:animate-fade-in" />
        <AlertDialog.Content className="fixed left-1/2 top-[20vh] z-50 w-[calc(100vw-2rem)] max-w-sm -translate-x-1/2 rounded-[var(--radius-overlay)] border border-line bg-surface-1 p-5 data-[state=open]:animate-fade-in">
          <AlertDialog.Title className="text-base font-semibold">Delete this {noun}?</AlertDialog.Title>
          <AlertDialog.Description className="mt-2 text-sm text-ink-3">
            “{title}” will be deleted. {CONSEQUENCES[kind]}
          </AlertDialog.Description>
          <div className="mt-5 flex justify-end gap-2">
            <AlertDialog.Cancel asChild>
              <Button variant="ghost">Keep it</Button>
            </AlertDialog.Cancel>
            <Button
              variant="danger"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const r = await ACTIONS[kind]({ id });
                  toastDeleted(kind, r);
                  if (r.ok) {
                    setOpen(false);
                    if (redirectTo) router.push(redirectTo);
                  }
                })
              }
            >
              {pending ? "Deleting…" : `Delete ${noun}`}
            </Button>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
