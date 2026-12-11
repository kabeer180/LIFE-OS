"use client";

import * as React from "react";
import { AlertDialog } from "radix-ui";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { deleteTask } from "@/server/actions/tasks";
import { deleteEvent } from "@/server/actions/events";
import { deleteNote } from "@/server/actions/notes";

const ACTIONS = { task: deleteTask, event: deleteEvent, note: deleteNote } as const;
const NOUNS = { task: "task", event: "event", note: "note" } as const;

/** Delete with an explicit confirmation step. LifeOS never deletes data silently. */
export function DeleteButton({ kind, id, title }: { kind: keyof typeof ACTIONS; id: string; title: string }) {
  const [open, setOpen] = React.useState(false);
  const [pending, start] = React.useTransition();
  const noun = NOUNS[kind];

  return (
    <AlertDialog.Root open={open} onOpenChange={setOpen}>
      <AlertDialog.Trigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={`Delete ${noun} “${title}”`} className="text-ink-4 hover:text-signal">
          <Trash2 />
        </Button>
      </AlertDialog.Trigger>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-50 bg-black/70 data-[state=open]:animate-fade-in" />
        <AlertDialog.Content className="fixed left-1/2 top-[20vh] z-50 w-[calc(100vw-2rem)] max-w-sm -translate-x-1/2 rounded-[var(--radius-overlay)] border border-line bg-surface-1 p-5 data-[state=open]:animate-fade-in">
          <AlertDialog.Title className="text-base font-semibold">Delete this {noun}?</AlertDialog.Title>
          <AlertDialog.Description className="mt-2 text-sm text-ink-3">
            “{title}” will be permanently deleted. The deletion is recorded in your activity log.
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
                  if (r.ok) {
                    toast.success(r.message);
                    setOpen(false);
                  } else toast.error(r.message);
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
