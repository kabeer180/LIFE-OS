"use client";

import * as React from "react";
import Link from "next/link";
import { useTransition } from "react";
import { Bell, CircleStop, LogOut, Settings as SettingsIcon } from "lucide-react";
import { DropdownMenu, Popover } from "radix-ui";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { signOut } from "@/server/actions/auth";
import { stopFocus } from "@/server/actions/focus";
import { markAllNotificationsRead } from "@/server/actions/notifications";

export function useElapsed(startedAt: string | null) {
  const [now, setNow] = React.useState(() => Date.now());
  React.useEffect(() => {
    if (!startedAt) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [startedAt]);
  if (!startedAt) return 0;
  return Math.max(0, Math.floor((now - new Date(startedAt).getTime()) / 1000));
}

export function formatElapsed(totalSeconds: number) {
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function TimerPill({ timer }: { timer: { id: string; started_at: string; task_title: string | null } }) {
  const elapsed = useElapsed(timer.started_at);
  const [pending, start] = useTransition();
  return (
    <div className="flex h-8 items-center gap-2 rounded-full border border-lume/30 bg-lume/10 pl-3 pr-1 text-sm">
      <span aria-hidden className="size-1.5 animate-pulse rounded-full bg-lume" />
      <span className="font-numeric text-lume">{formatElapsed(elapsed)}</span>
      {timer.task_title && <span className="hidden max-w-[180px] truncate text-ink-2 md:inline">{timer.task_title}</span>}
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await stopFocus({ id: timer.id });
            if (r.ok) toast.success(r.message);
            else toast.error(r.message);
          })
        }
        className="grid size-6 place-items-center rounded-full text-ink-2 transition-colors hover:bg-surface-3 hover:text-ink-1 disabled:opacity-50"
        aria-label="Stop focus session"
      >
        <CircleStop className="size-4" />
      </button>
    </div>
  );
}

export type NotificationItem = { id: string; title: string; body: string | null; link: string | null; created_at: string; read_at: string | null };

export function NotificationsMenu({ items, unread }: { items: NotificationItem[]; unread: number }) {
  const [pending, start] = useTransition();
  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"} className="relative">
          <Bell />
          {unread > 0 && <span aria-hidden className="absolute right-1.5 top-1.5 size-1.5 rounded-full bg-brass" />}
        </Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={8}
          className="z-50 w-[340px] rounded-[var(--radius-panel)] border border-line bg-surface-1 p-2 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.9)] data-[state=open]:animate-fade-in"
        >
          <div className="flex items-center justify-between px-2 py-1.5">
            <p className="text-sm font-semibold">Notifications</p>
            {unread > 0 && (
              <button
                type="button"
                disabled={pending}
                className="text-[13px] text-ink-3 hover:text-ink-1 disabled:opacity-50"
                onClick={() => start(async () => void (await markAllNotificationsRead()))}
              >
                Mark all read
              </button>
            )}
          </div>
          {items.length === 0 ? (
            <p className="px-2 py-6 text-sm text-ink-3">
              Nothing here yet. Reminders and automation results will appear here once Automations arrive in phase 5.
            </p>
          ) : (
            <ul className="scrollbar-thin max-h-[360px] overflow-y-auto">
              {items.map((n) => (
                <li key={n.id} className="rounded-md px-2 py-2 hover:bg-surface-2">
                  {n.link ? (
                    <Link href={n.link} className="block">
                      <NotificationBody n={n} />
                    </Link>
                  ) : (
                    <NotificationBody n={n} />
                  )}
                </li>
              ))}
            </ul>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

function NotificationBody({ n }: { n: NotificationItem }) {
  return (
    <div className="flex gap-2">
      <span aria-hidden className={cn("mt-1.5 size-1.5 shrink-0 rounded-full", n.read_at ? "bg-transparent" : "bg-brass")} />
      <div className="min-w-0">
        <p className="truncate text-sm text-ink-1">{n.title}</p>
        {n.body && <p className="line-clamp-2 text-[13px] text-ink-3">{n.body}</p>}
      </div>
    </div>
  );
}

export function UserMenu({ name, email }: { name: string; email: string | null }) {
  const initials = name
    .split(/\s+/)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          aria-label="Account menu"
          className="ml-1 grid size-8 place-items-center rounded-full border border-line bg-surface-2 text-[12px] font-semibold text-ink-1 transition-colors hover:border-line-strong"
        >
          {initials || "?"}
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={8}
          className="z-50 w-60 rounded-[var(--radius-panel)] border border-line bg-surface-1 p-1.5 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.9)] data-[state=open]:animate-fade-in"
        >
          <div className="px-2.5 py-2">
            <p className="truncate text-sm font-medium">{name}</p>
            {email && <p className="truncate text-[13px] text-ink-3">{email}</p>}
          </div>
          <DropdownMenu.Separator className="my-1 h-px bg-line" />
          <DropdownMenu.Item asChild>
            <Link
              href="/settings"
              className="flex h-8 cursor-default items-center gap-2 rounded-md px-2.5 text-sm text-ink-2 outline-none data-[highlighted]:bg-surface-2 data-[highlighted]:text-ink-1"
            >
              <SettingsIcon className="size-4" /> Settings
            </Link>
          </DropdownMenu.Item>
          <DropdownMenu.Item
            onSelect={() => void signOut()}
            className="flex h-8 cursor-default items-center gap-2 rounded-md px-2.5 text-sm text-ink-2 outline-none data-[highlighted]:bg-surface-2 data-[highlighted]:text-ink-1"
          >
            <LogOut className="size-4" /> Sign out
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
