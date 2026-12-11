"use client";

import { useRouter } from "next/navigation";
import { Command } from "cmdk";
import { Dialog as DialogPrimitive } from "radix-ui";
import { CalendarPlus, CheckSquare, LogOut, NotebookPen } from "lucide-react";
import { NAV_GROUPS } from "@/lib/navigation";
import { signOut } from "@/server/actions/auth";
import { useShell } from "./shell-context";

const itemClass =
  "flex h-10 cursor-default items-center gap-3 rounded-[var(--radius-control)] px-3 text-sm text-ink-2 data-[selected=true]:bg-surface-2 data-[selected=true]:text-ink-1";

export function CommandPalette() {
  const router = useRouter();
  const { paletteOpen, setPaletteOpen, openCapture } = useShell();

  const go = (href: string) => {
    setPaletteOpen(false);
    router.push(href);
  };

  return (
    <DialogPrimitive.Root open={paletteOpen} onOpenChange={setPaletteOpen}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/70 backdrop-blur-[2px] data-[state=open]:animate-fade-in" />
        <DialogPrimitive.Content className="fixed left-1/2 top-[14vh] z-50 w-[calc(100vw-2rem)] max-w-xl -translate-x-1/2 overflow-hidden rounded-[var(--radius-overlay)] border border-line bg-surface-1 shadow-[0_24px_80px_-20px_rgba(0,0,0,0.9)] data-[state=open]:animate-fade-in focus:outline-none">
          <DialogPrimitive.Title className="sr-only">Search and commands</DialogPrimitive.Title>
          <DialogPrimitive.Description className="sr-only">Jump to a module or run a command</DialogPrimitive.Description>
          <Command label="Search and commands" loop>
            <Command.Input
              autoFocus
              placeholder="Go to a module or run a command…"
              className="h-12 w-full border-b border-line bg-transparent px-4 text-[15px] text-ink-1 placeholder:text-ink-4 focus:outline-none"
            />
            <Command.List className="scrollbar-thin max-h-[380px] overflow-y-auto p-2">
              <Command.Empty className="px-3 py-6 text-sm text-ink-3">No matching module or command.</Command.Empty>
              <Command.Group heading="Create" className="[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[12px] [&_[cmdk-group-heading]]:text-ink-4">
                <Command.Item className={itemClass} onSelect={() => openCapture("task")} keywords={["add", "todo"]}>
                  <CheckSquare className="size-4 text-brass" /> New task
                </Command.Item>
                <Command.Item className={itemClass} onSelect={() => openCapture("event")} keywords={["add", "schedule", "class", "exam", "meeting"]}>
                  <CalendarPlus className="size-4 text-sky" /> New event
                </Command.Item>
                <Command.Item className={itemClass} onSelect={() => openCapture("note")} keywords={["add", "idea", "link", "save"]}>
                  <NotebookPen className="size-4 text-iris" /> New note
                </Command.Item>
              </Command.Group>
              {NAV_GROUPS.map((g) => (
                <Command.Group
                  key={g.label}
                  heading={g.label}
                  className="[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[12px] [&_[cmdk-group-heading]]:text-ink-4"
                >
                  {g.modules.map((m) => (
                    <Command.Item key={m.key} className={itemClass} onSelect={() => go(m.href)} value={`go ${m.label}`}>
                      <m.icon className="size-4 text-ink-3" />
                      {m.label}
                      {m.status === "planned" && <span className="ml-auto text-[12px] text-ink-4">Phase {m.phase}</span>}
                    </Command.Item>
                  ))}
                </Command.Group>
              ))}
              <Command.Group heading="Account" className="[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[12px] [&_[cmdk-group-heading]]:text-ink-4">
                <Command.Item className={itemClass} onSelect={() => void signOut()} keywords={["log out", "logout"]}>
                  <LogOut className="size-4 text-ink-3" /> Sign out
                </Command.Item>
              </Command.Group>
            </Command.List>
          </Command>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
