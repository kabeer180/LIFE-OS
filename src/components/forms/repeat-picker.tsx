"use client";

import * as React from "react";
import { Input, Label, Select } from "@/components/ui/field";
import { describeRule, formatRule, MAX_INTERVAL, parseRule, WEEKDAY_SHORT, type Freq, type Recurrence } from "@/lib/recurrence";
import { weekdayOf } from "@/lib/time/zone";
import { cn } from "@/lib/utils";

const PRESETS: { key: string; label: string; rule: string | null }[] = [
  { key: "none", label: "Does not repeat", rule: null },
  { key: "daily", label: "Every day", rule: "FREQ=DAILY" },
  { key: "weekdays", label: "Every weekday (Mon–Fri)", rule: "FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR" },
  { key: "weekly", label: "Every week", rule: "FREQ=WEEKLY" },
  { key: "biweekly", label: "Every 2 weeks", rule: "FREQ=WEEKLY;INTERVAL=2" },
  { key: "monthly", label: "Every month", rule: "FREQ=MONTHLY" },
  { key: "yearly", label: "Every year", rule: "FREQ=YEARLY" },
  { key: "custom", label: "Custom…", rule: null },
];

const MONDAY_FIRST = [1, 2, 3, 4, 5, 6, 0];

function presetFor(rule: string | null) {
  if (!rule) return "none";
  return PRESETS.find((p) => p.rule === rule)?.key ?? "custom";
}

/**
 * Picks a repeat pattern and writes the rule into a hidden field named
 * `name`. `anchor` is the first date (the due or start date), used to
 * describe the pattern. Tasks can also repeat a set time after completion.
 */
export function RepeatPicker({
  id,
  name = "recurrence_rule",
  defaultValue,
  anchor,
  allowFromCompletion = false,
  error,
  onChange,
  value: controlled,
}: {
  id: string;
  name?: string;
  defaultValue?: string | null;
  anchor?: string | null;
  allowFromCompletion?: boolean;
  error?: string[];
  onChange?: (rule: string | null) => void;
  /** When given, the picker follows this value (for example, from the one-line parser). */
  value?: string | null;
}) {
  const isControlled = controlled !== undefined;
  const [internal, setInternal] = React.useState<string | null>(defaultValue ?? null);
  const [customMode, setCustomMode] = React.useState(() => presetFor(defaultValue ?? null) === "custom");
  const rule = isControlled ? (controlled ?? null) : internal;
  const preset = customMode ? "custom" : presetFor(rule);
  const parsed = parseRule(rule);

  const setRule = (next: string | null) => {
    if (!isControlled) setInternal(next);
    onChange?.(next);
  };

  const custom: Recurrence = parsed ?? { freq: "WEEKLY", interval: 1, byDay: [], fromCompletion: false, until: null };
  const updateCustom = (patch: Partial<Recurrence>) => {
    const next = { ...custom, ...patch };
    if (next.freq !== "WEEKLY" || next.fromCompletion) next.byDay = [];
    next.interval = Math.max(1, Math.min(MAX_INTERVAL, Math.floor(next.interval) || 1));
    setRule(formatRule(next));
  };

  return (
    <div className="flex flex-col gap-2">
      <input type="hidden" name={name} value={rule ?? ""} />
      <Select
        id={id}
        value={preset}
        aria-invalid={!!error?.length}
        onChange={(e) => {
          const key = e.target.value;
          setCustomMode(key === "custom");
          if (key === "custom") setRule(formatRule(custom));
          else setRule(PRESETS.find((p) => p.key === key)?.rule ?? null);
        }}
      >
        {PRESETS.map((p) => (
          <option key={p.key} value={p.key}>
            {p.label}
          </option>
        ))}
      </Select>

      {preset === "custom" && (
        <div className="grid gap-3 rounded-[var(--radius-control)] border border-line bg-canvas p-3">
          <div className="flex flex-wrap items-center gap-2 text-sm text-ink-2">
            <span>Every</span>
            <Input
              aria-label="Interval"
              type="number"
              min={1}
              max={MAX_INTERVAL}
              value={custom.interval}
              onChange={(e) => updateCustom({ interval: Number(e.target.value) })}
              className="h-8 w-16"
            />
            <Select
              aria-label="Unit"
              value={custom.freq}
              onChange={(e) => updateCustom({ freq: e.target.value as Freq })}
              className="h-8 w-28"
            >
              <option value="DAILY">{custom.interval === 1 ? "day" : "days"}</option>
              <option value="WEEKLY">{custom.interval === 1 ? "week" : "weeks"}</option>
              <option value="MONTHLY">{custom.interval === 1 ? "month" : "months"}</option>
              <option value="YEARLY">{custom.interval === 1 ? "year" : "years"}</option>
            </Select>
          </div>

          {custom.freq === "WEEKLY" && !custom.fromCompletion && (
            <div role="group" aria-label="On these days" className="flex flex-wrap gap-1">
              {MONDAY_FIRST.map((d) => {
                const on = custom.byDay.includes(d);
                return (
                  <button
                    key={d}
                    type="button"
                    aria-pressed={on}
                    onClick={() => updateCustom({ byDay: on ? custom.byDay.filter((x) => x !== d) : [...custom.byDay, d] })}
                    className={cn(
                      "h-7 min-w-10 rounded-md border px-2 text-[12px] transition-colors",
                      on ? "border-brass/60 bg-brass/15 text-ink-1" : "border-line text-ink-3 hover:border-line-strong hover:text-ink-1",
                    )}
                  >
                    {WEEKDAY_SHORT[d]}
                  </button>
                );
              })}
            </div>
          )}

          {allowFromCompletion && (
            <label className="flex items-center gap-2 text-sm text-ink-2">
              <input
                type="checkbox"
                checked={custom.fromCompletion}
                onChange={(e) => updateCustom({ fromCompletion: e.target.checked })}
                className="size-4 accent-[var(--color-brass)]"
              />
              Count from when I complete it
            </label>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <Label htmlFor={`${id}-until`} className="font-normal text-ink-3">
              Ends
            </Label>
            <Input
              id={`${id}-until`}
              type="date"
              value={custom.until ?? ""}
              min={anchor ?? undefined}
              onChange={(e) => updateCustom({ until: e.target.value || null })}
              className="h-8 w-40"
            />
            {custom.until && (
              <button type="button" className="text-[13px] text-ink-3 hover:text-ink-1" onClick={() => updateCustom({ until: null })}>
                Never
              </button>
            )}
          </div>
        </div>
      )}

      {parsed && (
        <p className="text-[13px] text-ink-3">
          {describeRule(parsed, anchor)}
          {anchor && parsed.freq === "WEEKLY" && parsed.byDay.length && !parsed.byDay.includes(weekdayOf(anchor))
            ? ". The first date doesn't fall on these days; it still counts once."
            : ""}
        </p>
      )}
      {error?.length ? <p className="text-[13px] text-signal">{error[0]}</p> : null}
    </div>
  );
}

const REMINDER_OPTIONS: { value: string; label: string }[] = [
  { value: "", label: "No reminder" },
  { value: "0", label: "At the time" },
  { value: "5", label: "5 minutes before" },
  { value: "15", label: "15 minutes before" },
  { value: "30", label: "30 minutes before" },
  { value: "60", label: "1 hour before" },
  { value: "120", label: "2 hours before" },
  { value: "1440", label: "1 day before" },
  { value: "2880", label: "2 days before" },
  { value: "10080", label: "1 week before" },
];

export function ReminderSelect({
  id,
  defaultValue,
  disabled,
  error,
}: {
  id: string;
  defaultValue?: number | null;
  disabled?: boolean;
  error?: string[];
}) {
  const initial = defaultValue == null ? "" : String(defaultValue);
  const known = REMINDER_OPTIONS.some((o) => o.value === initial);
  return (
    <Select id={id} name="remind" defaultValue={initial} disabled={disabled} aria-invalid={!!error?.length}>
      {!known && <option value={initial}>{Number(initial)} minutes before</option>}
      {REMINDER_OPTIONS.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </Select>
  );
}
