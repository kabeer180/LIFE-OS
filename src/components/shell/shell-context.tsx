"use client";

import * as React from "react";
import { useRouter } from "next/navigation";

export type CaptureKind = "task" | "event" | "note";

/** Values a page can pre-fill when it opens capture, such as the project being viewed. */
export type CaptureDefaults = {
  date?: string;
  start_time?: string;
  end_time?: string;
  project_id?: string;
  goal_id?: string;
};

type ShellState = {
  captureOpen: boolean;
  captureKind: CaptureKind;
  captureDefaults: CaptureDefaults;
  openCapture: (kind?: CaptureKind, defaults?: CaptureDefaults) => void;
  shortcutsOpen: boolean;
  setShortcutsOpen: (open: boolean) => void;
  setCaptureOpen: (open: boolean) => void;
  paletteOpen: boolean;
  setPaletteOpen: (open: boolean) => void;
  navOpen: boolean;
  setNavOpen: (open: boolean) => void;
};

const ShellContext = React.createContext<ShellState | null>(null);

function isTypingTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
}

/** "g" followed by one of these keys jumps to a page. */
export const GO_KEYS: Record<string, string> = {
  h: "/home",
  p: "/plan",
  r: "/review",
  t: "/tasks",
  c: "/calendar",
  j: "/projects",
  o: "/goals",
  b: "/habits",
  n: "/brain",
  s: "/settings",
};

export function ShellProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const goPending = React.useRef(0);
  const [captureOpen, setCaptureOpen] = React.useState(false);
  const [captureKind, setCaptureKind] = React.useState<CaptureKind>("task");
  const [paletteOpen, setPaletteOpen] = React.useState(false);
  const [navOpen, setNavOpen] = React.useState(false);
  const [shortcutsOpen, setShortcutsOpen] = React.useState(false);
  const [captureDefaults, setCaptureDefaults] = React.useState<CaptureDefaults>({});

  const openCapture = React.useCallback((kind: CaptureKind = "task", defaults: CaptureDefaults = {}) => {
    setCaptureKind(kind);
    setCaptureDefaults(defaults);
    setPaletteOpen(false);
    setCaptureOpen(true);
  }, []);

  React.useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((o) => !o);
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey || isTypingTarget(e.target)) return;
      if (document.querySelector("[role=dialog],[role=alertdialog]")) return;
      const now = Date.now();
      if (goPending.current && now - goPending.current < 1200) {
        goPending.current = 0;
        const href = GO_KEYS[e.key.toLowerCase()];
        if (href) {
          e.preventDefault();
          router.push(href);
        }
        return;
      }
      if (e.key === "g") {
        goPending.current = now;
        return;
      }
      if (e.key === "c") {
        e.preventDefault();
        openCapture("task");
      } else if (e.key === "/") {
        e.preventDefault();
        setPaletteOpen(true);
      } else if (e.key === "?") {
        e.preventDefault();
        setShortcutsOpen(true);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openCapture, router]);

  const value = React.useMemo(
    () => ({
      captureOpen,
      captureKind,
      captureDefaults,
      openCapture,
      setCaptureOpen,
      paletteOpen,
      setPaletteOpen,
      navOpen,
      setNavOpen,
      shortcutsOpen,
      setShortcutsOpen,
    }),
    [captureOpen, captureKind, captureDefaults, openCapture, paletteOpen, navOpen, shortcutsOpen],
  );

  return <ShellContext value={value}>{children}</ShellContext>;
}

export function useShell() {
  const ctx = React.use(ShellContext);
  if (!ctx) throw new Error("useShell must be used inside ShellProvider");
  return ctx;
}
