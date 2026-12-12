"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import { Menu, Plus, Search } from "lucide-react";
import { Dialog as DialogPrimitive } from "radix-ui";
import { ALL_MODULES } from "@/lib/navigation";
import { Button } from "@/components/ui/button";
import { Wordmark } from "./wordmark";
import { NavList } from "./sidebar";
import { useShell } from "./shell-context";

const titleClass = "truncate text-[15px] font-semibold text-ink-1";

function PageTitle() {
  const pathname = usePathname();
  const m = ALL_MODULES.find((x) => pathname === x.href || pathname.startsWith(`${x.href}/`));
  const label = m?.label ?? (pathname.startsWith("/review") ? "Weekly review" : "LifeOS");
  return <h1 className={titleClass}>{label}</h1>;
}

export function Topbar({ status }: { status: React.ReactNode }) {
  const { navOpen, setNavOpen, setPaletteOpen, openCapture } = useShell();

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-line bg-canvas/85 px-4 backdrop-blur-md sm:px-6">
      <DialogPrimitive.Root open={navOpen} onOpenChange={setNavOpen}>
        <DialogPrimitive.Trigger asChild>
          <Button variant="ghost" size="icon-sm" className="lg:hidden" aria-label="Open navigation">
            <Menu />
          </Button>
        </DialogPrimitive.Trigger>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/70 data-[state=open]:animate-fade-in" />
          <DialogPrimitive.Content className="scrollbar-thin fixed inset-y-0 left-0 z-50 w-[280px] overflow-y-auto border-r border-line bg-canvas p-4 data-[state=open]:animate-fade-in focus:outline-none">
            <DialogPrimitive.Title className="sr-only">Navigation</DialogPrimitive.Title>
            <DialogPrimitive.Description className="sr-only">Go to a LifeOS module</DialogPrimitive.Description>
            <div className="mb-6 px-2 pt-1">
              <Wordmark />
            </div>
            <NavList onNavigate={() => setNavOpen(false)} />
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>

      <React.Suspense fallback={<h1 className={titleClass}>LifeOS</h1>}>
        <PageTitle />
      </React.Suspense>

      <div className="ml-auto flex items-center gap-1.5">
        <Button variant="ghost" size="icon-sm" className="lg:hidden" aria-label="Capture" onClick={() => openCapture("task")}>
          <Plus />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          className="lg:hidden"
          aria-label="Search and commands"
          onClick={() => setPaletteOpen(true)}
        >
          <Search />
        </Button>
        {status}
      </div>
    </header>
  );
}
