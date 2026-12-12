"use client";

import * as React from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label, Textarea } from "@/components/ui/field";
import { Panel, SectionHeading } from "@/components/ui/misc";
import { relativeDayLabel } from "@/lib/time/zone";
import { cn } from "@/lib/utils";
import { shutdownDay } from "@/server/actions/plans";

type Unfinished = { id: string; title: string; due_date: string | null };
type Move = "tomorrow" | "keep" | "unplan";

const MOVE_LABELS: Record<Move, string> = { tomorrow: "Tomorrow", keep: "Leave as is", unplan: "Unplan" };

function Scale({ id, label, value, onChange, low, high }: { id: string; label: string; value: number | null; onChange: (v: number | null) => void; low: string; high: string }) {
  return (
    <fieldset className="flex flex-col gap-1.5">
      <legend className="mb-1 text-[13px] font-medium text-ink-2">{label}</legend>
      <div className="flex items-center gap-2">
        <span className="w-12 text-right text-[12px] text-ink-4">{low}</span>
        <div className="inline-flex rounded-[var(--radius-control)] border border-line bg-canvas p-0.5">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              id={n === 1 ? id : undefined}
              type="button"
              aria-pressed={value === n}
              aria-label={`${label} ${n} of 5`}
              onClick={() => onChange(value === n ? null : n)}
              className={cn("font-numeric h-8 w-9 rounded-[5px] text-sm transition-colors", value === n ? "bg-brass text-brass-ink" : "text-ink-3 hover:text-ink-1")}
            >
              {n}
            </button>
          ))}
        </div>
        <span className="w-12 text-[12px] text-ink-4">{high}</span>
      </div>
    </fieldset>
  );
}

export function ShutdownForm({
  date,
  today,
  unfinished,
  initial,
}: {
  date: string;
  today: string;
  unfinished: Unfinished[];
  initial: { wins: string | null; reflection: string | null; energy: number | null; mood: number | null; shutdown_at: string | null };
}) {
  const [moves, setMoves] = React.useState<Record<string, Move>>(() => Object.fromEntries(unfinished.map((t) => [t.id, "tomorrow" as Move])));
  const [wins, setWins] = React.useState(initial.wins ?? "");
  const [reflection, setReflection] = React.useState(initial.reflection ?? "");
  const [energy, setEnergy] = React.useState<number | null>(initial.energy);
  const [mood, setMood] = React.useState<number | null>(initial.mood);
  const [pending, start] = React.useTransition();

  const submit = (ev: React.FormEvent) => {
    ev.preventDefault();
    start(async () => {
      const r = await shutdownDay({
        date,
        wins,
        reflection,
        energy,
        mood,
        moves: unfinished.map((t) => ({ id: t.id, action: moves[t.id] ?? "keep" })),
      });
      if (r.ok) toast.success(r.message);
      else toast.error(r.message);
    });
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-6">
      <Panel className="p-5">
        <SectionHeading title="Still open" detail={unfinished.length ? `${unfinished.length}` : undefined} className="mb-3" />
        {unfinished.length === 0 ? (
          <p className="text-sm text-ink-3">Nothing planned is left open. Well done.</p>
        ) : (
          <>
            <p className="mb-3 text-[13px] text-ink-3">Decide where each one goes, so tomorrow starts clean. Moving a task due today also moves its deadline to tomorrow.</p>
            <ul className="divide-y divide-line border-y border-line">
              {unfinished.map((t) => (
                <li key={t.id} className="flex flex-wrap items-center gap-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <Link href={`/tasks/${t.id}`} className="block truncate text-sm text-ink-1 hover:underline">
                      {t.title}
                    </Link>
                    {t.due_date && <p className={cn("text-[12px]", t.due_date < today ? "text-signal" : "text-ink-3")}>Due {relativeDayLabel(t.due_date, today).toLowerCase()}</p>}
                  </div>
                  <div role="radiogroup" aria-label={`What to do with “${t.title}”`} className="inline-flex rounded-[var(--radius-control)] border border-line bg-canvas p-0.5">
                    {(Object.keys(MOVE_LABELS) as Move[]).map((m) => (
                      <button
                        key={m}
                        type="button"
                        role="radio"
                        aria-checked={moves[t.id] === m}
                        onClick={() => setMoves((s) => ({ ...s, [t.id]: m }))}
                        className={cn("h-7 rounded-[5px] px-2.5 text-[12px] transition-colors", moves[t.id] === m ? "bg-surface-3 text-ink-1" : "text-ink-3 hover:text-ink-1")}
                      >
                        {MOVE_LABELS[m]}
                      </button>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </Panel>

      <Panel className="flex flex-col gap-4 p-5">
        <SectionHeading title="Reflect" />
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="shutdown-wins">What went well?</Label>
          <Textarea id="shutdown-wins" value={wins} maxLength={2000} onChange={(e) => setWins(e.target.value)} rows={3} placeholder="Small wins count." />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="shutdown-reflection">What got in the way, and what will you do differently?</Label>
          <Textarea id="shutdown-reflection" value={reflection} maxLength={2000} onChange={(e) => setReflection(e.target.value)} rows={3} />
        </div>
        <div className="flex flex-wrap gap-6">
          <Scale id="shutdown-energy" label="Energy" value={energy} onChange={setEnergy} low="Drained" high="Charged" />
          <Scale id="shutdown-mood" label="Mood" value={mood} onChange={setMood} low="Low" high="Great" />
        </div>
        <p className="text-[12px] text-ink-4">Energy and mood are what you enter here, by hand. Nothing is measured automatically.</p>
      </Panel>

      <div className="flex justify-end">
        <Button type="submit" variant="primary" size="lg" disabled={pending}>
          {pending ? "Closing…" : initial.shutdown_at ? "Update shutdown" : "Close the day"}
        </Button>
      </div>
    </form>
  );
}
