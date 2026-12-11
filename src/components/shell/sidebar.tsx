"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Search, Plus } from "lucide-react";
import { NAV_GROUPS } from "@/lib/navigation";
import { cn } from "@/lib/utils";
import { Kbd } from "@/components/ui/misc";
import { Wordmark } from "./wordmark";
import { useShell } from "./shell-context";

/**
 * The pathname is runtime data on routes with unlisted dynamic params, so the
 * active marker streams in behind a Suspense boundary there. Everywhere else it
 * renders immediately.
 */
export function NavList({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <React.Suspense fallback={<NavLinks pathname={null} onNavigate={onNavigate} />}>
      <ActiveNavLinks onNavigate={onNavigate} />
    </React.Suspense>
  );
}

function ActiveNavLinks({ onNavigate }: { onNavigate?: () => void }) {
  return <NavLinks pathname={usePathname()} onNavigate={onNavigate} />;
}

function NavLinks({ pathname, onNavigate }: { pathname: string | null; onNavigate?: () => void }) {
  return (
    <nav aria-label="Modules" className="flex flex-col gap-5">
      {NAV_GROUPS.map((group) => (
        <div key={group.label} className="flex flex-col gap-0.5">
          <p className="px-3 pb-1 text-[12px] font-medium text-ink-4">{group.label}</p>
          {group.modules.map((m) => {
            const active = pathname !== null && (pathname === m.href || pathname.startsWith(`${m.href}/`));
            const Icon = m.icon;
            return (
              <Link
                key={m.key}
                href={m.href}
                onClick={onNavigate}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "group relative flex h-9 items-center gap-3 rounded-[var(--radius-control)] px-3 text-sm transition-colors",
                  active ? "bg-surface-2 text-ink-1" : "text-ink-2 hover:bg-surface-1 hover:text-ink-1",
                )}
              >
                {active && <span aria-hidden className="absolute left-0 top-2 bottom-2 w-[2px] rounded-full bg-brass" />}
                <Icon className={cn("size-4 shrink-0", active ? "text-brass" : "text-ink-3 group-hover:text-ink-2")} />
                <span className="truncate">{m.label}</span>
                {m.status === "planned" && (
                  <span className="ml-auto text-[11px] text-ink-4" title={`Arrives in phase ${m.phase}`}>
                    Phase {m.phase}
                  </span>
                )}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}

export function Sidebar() {
  const { openCapture, setPaletteOpen } = useShell();
  return (
    <aside className="sticky top-0 hidden h-dvh w-[244px] shrink-0 flex-col border-r border-line bg-canvas lg:flex">
      <div className="flex h-14 items-center px-5">
        <Link href="/home" aria-label="LifeOS home">
          <Wordmark />
        </Link>
      </div>
      <div className="flex flex-col gap-1 px-3 pb-4">
        <button
          type="button"
          onClick={() => openCapture("task")}
          className="flex h-9 items-center gap-3 rounded-[var(--radius-control)] bg-surface-2 px-3 text-sm text-ink-1 transition-colors hover:bg-surface-3"
        >
          <Plus className="size-4 text-brass" />
          Capture
          <Kbd className="ml-auto">C</Kbd>
        </button>
        <button
          type="button"
          onClick={() => setPaletteOpen(true)}
          className="flex h-9 items-center gap-3 rounded-[var(--radius-control)] px-3 text-sm text-ink-2 transition-colors hover:bg-surface-1 hover:text-ink-1"
        >
          <Search className="size-4 text-ink-3" />
          Search
          <Kbd className="ml-auto">⌘K</Kbd>
        </button>
      </div>
      <div className="scrollbar-thin flex-1 overflow-y-auto px-3 pb-6">
        <NavList />
      </div>
    </aside>
  );
}
