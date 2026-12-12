"use client";

import * as React from "react";
import { toast } from "sonner";
import { Select } from "@/components/ui/field";
import { setGoalStatus } from "@/server/actions/goals";
import { setProjectStatus } from "@/server/actions/projects";

const OPTIONS = {
  project: [
    ["planning", "Planning"],
    ["active", "Active"],
    ["paused", "Paused"],
    ["completed", "Completed"],
    ["archived", "Archived"],
  ],
  goal: [
    ["active", "Active"],
    ["paused", "Paused"],
    ["completed", "Completed"],
    ["abandoned", "Abandoned"],
  ],
} as const;

/** Changes a project's or goal's status straight from its page. */
export function StatusSelect({ kind, id, status }: { kind: "project" | "goal"; id: string; status: string }) {
  const [value, setValue] = React.useState(status);
  const [pending, start] = React.useTransition();
  return (
    <Select
      aria-label={`${kind === "project" ? "Project" : "Goal"} status`}
      value={value}
      disabled={pending}
      className="h-8 w-auto text-[13px]"
      onChange={(e) => {
        const next = e.target.value;
        const previous = value;
        setValue(next);
        start(async () => {
          const r = kind === "project" ? await setProjectStatus({ id, status: next }) : await setGoalStatus({ id, status: next });
          if (r.ok) toast.success(r.message ?? "Updated.");
          else {
            setValue(previous);
            toast.error(r.message ?? "Couldn't update the status.");
          }
        });
      }}
    >
      {OPTIONS[kind].map(([v, l]) => (
        <option key={v} value={v}>
          {l}
        </option>
      ))}
    </Select>
  );
}
