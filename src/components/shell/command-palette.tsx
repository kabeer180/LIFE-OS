"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Command } from "cmdk";
import { Dialog as DialogPrimitive } from "radix-ui";
import {
  CalendarCheck,
  CalendarDays,
  CalendarPlus,
  CheckSquare,
  Flame,
  FolderKanban,
  Keyboard,
  Loader2,
  LogOut,
  Moon,
  NotebookPen,
  NotebookText,
  Target,
  type LucideIcon,
} from "lucide-react";
import { NAV_GROUPS } from "@/lib/navigation";
import { signOut } from "@/server/actions/auth";
import { searchEverything, type SearchHit } from "@/server/actions/search";
import { useShell } from "./shell-context";

const itemClass =
  "flex h-10 cursor-default items-center gap-3 rounded-[var(--radius-control)] px-3 text-sm text-ink-2 data-[selected=true]:bg-surface-2 data-[selected=true]:text-ink-1";
const groupClass = "[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[12px] [&_[cmdk-group-heading]]:text-ink-4";

const HIT_ICONS: Record<SearchHit["kind"], LucideIcon> = {
  task: CheckSquare,
  note: NotebookText,
  project: FolderKanban,
  goal: Target,
  habit: Flame,
  event: CalendarDays,
};

const HIT_LABELS: Record<SearchHit["kind"], string> = {
  task: "Task",
  note: "Note",
  project: "Project",
  goal: "Goal",
  habit: "Habit",
  event: "Event",
};

/** Debounced search across the user's own records. */
function useSearch(query: string, enabled: boolean) {
  const [hits, setHits] = React.useState<SearchHit[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const q = query.trim();
  const active = enabled && q.length >= 2;

  React.useEffect(() => {
    if (!active) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const r = await searchEverything({ q });
        if (cancelled) return;
        setHits(r.hits);
        setError(r.ok ? null : (r.message ?? "Search failed."));
      } catch {
        if (!cancelled) setError("Search failed. Check your connection.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 220);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [q, active]);

  return { hits: active ? hits : [], loading: active && loading, error: active ? error : null };
}

export function CommandPalette() {
  const router = useRouter();
  const { paletteOpen, setPaletteOpen, openCapture, setShortcutsOpen } = useShell();
  const [query, setQuery] = React.useState("");
  const { hits, loading, error } = useSearch(query, paletteOpen);

  const close = () => {
    setPaletteOpen(false);
    setQuery("");
  };
  const go = (href: string) => {
    close();
    router.push(href);
  };

  return (
    <DialogPrimitive.Root
      open={paletteOpen}
      onOpenChange={(open) => {
        setPaletteOpen(open);
        if (!open) setQuery("");
      }}
    >
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/70 backdrop-blur-[2px] data-[state=open]:animate-fade-in" />
        <DialogPrimitive.Content className="fixed left-1/2 top-[14vh] z-50 w-[calc(100vw-2rem)] max-w-xl -translate-x-1/2 overflow-hidden rounded-[var(--radius-overlay)] border border-line bg-surface-1 shadow-[0_24px_80px_-20px_rgba(0,0,0,0.9)] data-[state=open]:animate-fade-in focus:outline-none">
          <DialogPrimitive.Title className="sr-only">Search and commands</DialogPrimitive.Title>
          <DialogPrimitive.Description className="sr-only">Search your tasks, notes, projects, goals, habits and events, or run a command</DialogPrimitive.Description>
          <Command label="Search and commands" loop>
            <div className="relative">
              <Command.Input
                autoFocus
                value={query}
                onValueChange={setQuery}
                placeholder="Search everything, or type a command…"
                className="h-12 w-full border-b border-line bg-transparent px-4 pr-10 text-[15px] text-ink-1 placeholder:text-ink-4 focus:outline-none"
              />
              {loading && <Loader2 aria-label="Searching" className="absolute right-4 top-4 size-4 animate-spin text-ink-3" />}
            </div>
            <Command.List className="scrollbar-thin max-h-[420px] overflow-y-auto p-2">
              {!hits.length && !loading && <Command.Empty className="px-3 py-6 text-sm text-ink-3">Nothing matches “{query}”.</Command.Empty>}
              {error && <p className="px-3 py-2 text-[13px] text-signal">{error}</p>}
              {hits.length > 0 && (
                <Command.Group heading="Results" className={groupClass} forceMount>
                  {hits.map((h) => {
                    const Icon = HIT_ICONS[h.kind];
                    return (
                      <Command.Item key={`${h.kind}:${h.id}`} value={`${h.kind}:${h.id}`} forceMount className={itemClass} onSelect={() => go(h.href)}>
                        <Icon className="size-4 shrink-0 text-ink-3" />
                        <span className="truncate">{h.title}</span>
                        <span className="ml-auto shrink-0 text-[12px] text-ink-4">
                          {HIT_LABELS[h.kind]}
                          {h.detail ? `, ${h.detail}` : ""}
                        </span>
                      </Command.Item>
                    );
                  })}
                </Command.Group>
              )}
              <Command.Group heading="Create" className={groupClass}>
                <Command.Item className={itemClass} onSelect={() => openCapture("task")} keywords={["add", "todo", "new task"]}>
                  <CheckSquare className="size-4 text-brass" /> New task
                </Command.Item>
                <Command.Item className={itemClass} onSelect={() => openCapture("event")} keywords={["add", "schedule", "class", "exam", "meeting", "new event"]}>
                  <CalendarPlus className="size-4 text-sky" /> New event
                </Command.Item>
                <Command.Item className={itemClass} onSelect={() => openCapture("note")} keywords={["add", "idea", "link", "save", "new note"]}>
                  <NotebookPen className="size-4 text-iris" /> New note
                </Command.Item>
              </Command.Group>
              <Command.Group heading="Routines" className={groupClass}>
                <Command.Item className={itemClass} onSelect={() => go("/plan")} keywords={["morning", "today", "time block", "plan"]}>
                  <CalendarCheck className="size-4 text-brass" /> Plan my day
                </Command.Item>
                <Command.Item className={itemClass} onSelect={() => go("/plan/shutdown")} keywords={["evening", "end of day", "shutdown", "reflect"]}>
                  <Moon className="size-4 text-ink-3" /> Shut down for the day
                </Command.Item>
                <Command.Item className={itemClass} onSelect={() => go("/review")} keywords={["weekly", "week", "review", "retro"]}>
                  <CalendarDays className="size-4 text-ink-3" /> Weekly review
                </Command.Item>
                <Command.Item
                  className={itemClass}
                  onSelect={() => {
                    close();
                    setShortcutsOpen(true);
                  }}
                  keywords={["keyboard", "help", "hotkeys"]}
                >
                  <Keyboard className="size-4 text-ink-3" /> Keyboard shortcuts
                </Command.Item>
              </Command.Group>
              {NAV_GROUPS.map((g) => (
                <Command.Group key={g.label} heading={g.label} className={groupClass}>
                  {g.modules.map((m) => (
                    <Command.Item key={m.key} className={itemClass} onSelect={() => go(m.href)} value={`go ${m.label}`}>
                      <m.icon className="size-4 text-ink-3" />
                      {m.label}
                      {m.status === "planned" && <span className="ml-auto text-[12px] text-ink-4">Phase {m.phase}</span>}
                    </Command.Item>
                  ))}
                </Command.Group>
              ))}
              <Command.Group heading="Account" className={groupClass}>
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
