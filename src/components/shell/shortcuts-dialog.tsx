"use client";

import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Kbd } from "@/components/ui/misc";
import { useShell } from "./shell-context";

const GROUPS: { title: string; rows: { keys: string[]; label: string }[] }[] = [
  {
    title: "Anywhere",
    rows: [
      { keys: ["C"], label: "Capture a task, event or note" },
      { keys: ["⌘", "K"], label: "Search and commands (Ctrl K on Windows and Linux)" },
      { keys: ["/"], label: "Search" },
      { keys: ["?"], label: "Show these shortcuts" },
    ],
  },
  {
    title: "Go to",
    rows: [
      { keys: ["G", "H"], label: "Home" },
      { keys: ["G", "P"], label: "Plan your day" },
      { keys: ["G", "R"], label: "Weekly review" },
      { keys: ["G", "T"], label: "Tasks" },
      { keys: ["G", "C"], label: "Calendar" },
      { keys: ["G", "J"], label: "Projects" },
      { keys: ["G", "O"], label: "Goals" },
      { keys: ["G", "B"], label: "Habits" },
      { keys: ["G", "N"], label: "Second brain" },
      { keys: ["G", "S"], label: "Settings" },
    ],
  },
  {
    title: "Quick capture",
    rows: [
      { keys: ["tomorrow 7pm"], label: "Due date and time" },
      { keys: ["p1"], label: "Priority (p1 urgent … p4 low)" },
      { keys: ["#tag"], label: "Tag" },
      { keys: ["+project"], label: "Project" },
      { keys: ["~45m"], label: "Estimate" },
      { keys: ["every mon wed"], label: "Repeat" },
    ],
  },
];

export function ShortcutsDialog() {
  const { shortcutsOpen, setShortcutsOpen } = useShell();
  return (
    <Dialog open={shortcutsOpen} onOpenChange={setShortcutsOpen}>
      <DialogContent title="Keyboard shortcuts" description="Shortcuts work when you aren't typing in a field." className="max-w-xl">
        <div className="scrollbar-thin grid max-h-[65vh] gap-5 overflow-y-auto px-5 pb-5 pt-4 sm:grid-cols-2">
          {GROUPS.map((g) => (
            <section key={g.title} className={g.title === "Go to" ? "sm:row-span-2" : undefined}>
              <h3 className="mb-2 text-[13px] font-medium text-ink-3">{g.title}</h3>
              <ul className="flex flex-col gap-1.5">
                {g.rows.map((r) => (
                  <li key={r.label} className="flex items-center justify-between gap-3 text-sm text-ink-2">
                    <span>{r.label}</span>
                    <span className="flex shrink-0 gap-1">
                      {r.keys.map((k) => (
                        <Kbd key={k}>{k}</Kbd>
                      ))}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
