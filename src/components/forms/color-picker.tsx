"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

/** Accent colours drawn from the design system's palette. */
export const ACCENT_COLORS = [
  { value: "#d3b47c", name: "Brass" },
  { value: "#8fe3cf", name: "Lume" },
  { value: "#8ea8f5", name: "Sky" },
  { value: "#b49cf0", name: "Iris" },
  { value: "#f2786b", name: "Coral" },
  { value: "#e9a66b", name: "Amber" },
  { value: "#9aa1ab", name: "Graphite" },
] as const;

/** Picks an optional accent colour; submits it as a hidden `color` field. */
export function ColorPicker({ defaultValue, name = "color" }: { defaultValue?: string | null; name?: string }) {
  const [color, setColor] = React.useState(defaultValue ?? "");
  return (
    <fieldset>
      <legend className="mb-1.5 text-[13px] font-medium text-ink-2">Colour</legend>
      <input type="hidden" name={name} value={color} />
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          aria-pressed={!color}
          onClick={() => setColor("")}
          className={cn("h-7 rounded-full border px-2.5 text-[12px]", !color ? "border-ink-2 text-ink-1" : "border-line text-ink-3")}
        >
          None
        </button>
        {ACCENT_COLORS.map((c) => (
          <button
            key={c.value}
            type="button"
            aria-label={c.name}
            title={c.name}
            aria-pressed={color === c.value}
            onClick={() => setColor(c.value)}
            className={cn("size-7 rounded-full border-2 transition-transform", color === c.value ? "scale-110 border-ink-1" : "border-transparent")}
            style={{ backgroundColor: c.value }}
          />
        ))}
      </div>
    </fieldset>
  );
}
