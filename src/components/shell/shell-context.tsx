"use client";

import * as React from "react";

export type CaptureKind = "task" | "event" | "note";

type ShellState = {
  captureOpen: boolean;
  captureKind: CaptureKind;
  openCapture: (kind?: CaptureKind) => void;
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

export function ShellProvider({ children }: { children: React.ReactNode }) {
  const [captureOpen, setCaptureOpen] = React.useState(false);
  const [captureKind, setCaptureKind] = React.useState<CaptureKind>("task");
  const [paletteOpen, setPaletteOpen] = React.useState(false);
  const [navOpen, setNavOpen] = React.useState(false);

  const openCapture = React.useCallback((kind: CaptureKind = "task") => {
    setCaptureKind(kind);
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
      if (document.querySelector("[role=dialog]")) return;
      if (e.key === "c") {
        e.preventDefault();
        openCapture("task");
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openCapture]);

  const value = React.useMemo(
    () => ({ captureOpen, captureKind, openCapture, setCaptureOpen, paletteOpen, setPaletteOpen, navOpen, setNavOpen }),
    [captureOpen, captureKind, openCapture, paletteOpen, navOpen],
  );

  return <ShellContext value={value}>{children}</ShellContext>;
}

export function useShell() {
  const ctx = React.use(ShellContext);
  if (!ctx) throw new Error("useShell must be used inside ShellProvider");
  return ctx;
}
