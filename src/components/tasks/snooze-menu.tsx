"use client";

import * as React from "react";
import { DropdownMenu } from "radix-ui";
import { CalendarClock } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Input } from "@/components/ui/field";
import { addDays, weekdayOf } from "@/lib/time/zone";
import { rescheduleTask } from "@/server/actions/tasks";

const itemClass =
  "flex h-8 cursor-default items-center justify-between gap-4 rounded-md px-2.5 text-sm text-ink-2 outline-none data-[highlighted]:bg-surface-2 data-[highlighted]:text-ink-1";

/** Quick ways to move a task's deadline: today, tomorrow, the weekend, next week, a picked date, or none. */
export function SnoozeMenu({
  id,
  title,
  today,
  weekStartsOn,
  hasDate,
}: {
  id: string;
  title: string;
  today: string;
  weekStartsOn: number;
  hasDate: boolean;
}) {
  const [pending, start] = React.useTransition();
  const [picking, setPicking] = React.useState(false);

  const move = (date: string | null) =>
    start(async () => {
      const r = await rescheduleTask({ id, field: "due_date", date });
      if (r.ok) toast.success(r.message);
      else toast.error(r.message);
    });

  const wd = weekdayOf(today);
  const saturday = addDays(today, ((6 - wd + 7) % 7) || 7);
  const nextWeek = addDays(today, ((weekStartsOn - wd + 7) % 7) || 7);
  const options = [
    { label: "Today", date: today },
    { label: "Tomorrow", date: addDays(today, 1) },
    { label: "This weekend", date: saturday },
    { label: "Next week", date: nextWeek },
  ];
  const fmt = (d: string) =>
    new Date(`${d}T12:00:00Z`).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

  return (
    <>
      <DropdownMenu.Root>
        <DropdownMenu.Trigger asChild>
          <Button variant="ghost" size="icon-sm" disabled={pending} aria-label={`Reschedule “${title}”`} className="text-ink-4 hover:text-ink-1">
            <CalendarClock />
          </Button>
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content
            align="end"
            sideOffset={6}
            className="z-50 w-56 rounded-[var(--radius-panel)] border border-line bg-surface-1 p-1.5 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.9)] data-[state=open]:animate-fade-in"
          >
            <DropdownMenu.Label className="px-2.5 py-1 text-[12px] text-ink-4">Move deadline to</DropdownMenu.Label>
            {options.map((o) => (
              <DropdownMenu.Item key={o.label} className={itemClass} onSelect={() => move(o.date)}>
                {o.label}
                <span className="font-numeric text-[12px] text-ink-4">{fmt(o.date)}</span>
              </DropdownMenu.Item>
            ))}
            <DropdownMenu.Item className={itemClass} onSelect={() => setPicking(true)}>
              Pick a date…
            </DropdownMenu.Item>
            {hasDate && (
              <>
                <DropdownMenu.Separator className="my-1 h-px bg-line" />
                <DropdownMenu.Item className={itemClass} onSelect={() => move(null)}>
                  Remove deadline
                </DropdownMenu.Item>
              </>
            )}
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
      <Dialog open={picking} onOpenChange={setPicking}>
        <DialogContent title="Pick a deadline" description={`For “${title}”`} className="max-w-sm">
          <form
            className="flex items-end gap-2 px-5 pb-5 pt-4"
            onSubmit={(e) => {
              e.preventDefault();
              const value = String(new FormData(e.currentTarget).get("date") ?? "");
              if (!value) return;
              setPicking(false);
              move(value);
            }}
          >
            <Input name="date" type="date" required defaultValue={today} aria-label="New deadline" className="flex-1" autoFocus />
            <Button type="submit" variant="primary">
              Move
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
