import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { Moon } from "lucide-react";
import { getOnboardedViewer } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { addDays, minutesOfDayInZone, relativeDayLabel, timeToMinutes, todayInZone } from "@/lib/time/zone";
import { formatDuration } from "@/lib/focus/engine";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Panel, SectionHeading, Skeleton } from "@/components/ui/misc";
import { PageHeader } from "@/components/common/page-header";
import { PlanBoard } from "@/components/plan/plan-board";
import { getPlanData, type PlanBlock } from "@/server/queries/plan";

export const metadata: Metadata = { title: "Plan your day" };

export default function PlanPage({ searchParams }: PageProps<"/plan">) {
  return (
    <div className="mx-auto flex max-w-[1080px] flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <Suspense fallback={<Skeleton className="h-[560px]" />}>
        <Planner searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

function clock(min: number) {
  const h = Math.floor(min / 60) % 24;
  const m = min % 60;
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, "0")}${h < 12 ? "am" : "pm"}`;
}

async function Planner({ searchParams }: { searchParams: PageProps<"/plan">["searchParams"] }) {
  const params = await searchParams;
  const viewer = await getOnboardedViewer();
  const now = new Date();
  const today = todayInZone(viewer.timeZone, now);
  const raw = typeof params.date === "string" ? params.date : undefined;
  const date = raw && /^\d{4}-\d{2}-\d{2}$/.test(raw) && raw >= today && raw <= addDays(today, 14) ? raw : today;
  const supabase = await createClient();
  const data = await getPlanData(supabase, viewer, date, now, today);
  const nowMin = minutesOfDayInZone(now, viewer.timeZone);
  const evening = date === today && nowMin >= timeToMinutes(viewer.profile.day_ends_at) - 120;

  const timeline: ({ kind: "event"; block: PlanBlock } | { kind: "free"; start: number; end: number })[] = [
    ...data.blocks.filter((b) => !b.allDay).map((block) => ({ kind: "event" as const, block })),
    ...data.free.map((f) => ({ kind: "free" as const, start: f.start, end: f.end })),
  ].sort((a, b) => (a.kind === "event" ? a.block.startMin : a.start) - (b.kind === "event" ? b.block.startMin : b.start));
  const allDay = data.blocks.filter((b) => b.allDay);

  return (
    <>
      <PageHeader
        title={date === today ? "Plan your day" : `Plan ${relativeDayLabel(date, today).toLowerCase()}`}
        description="Choose what matters, see how it fits around your calendar, and block the time. Two minutes in the morning saves the afternoon."
        actions={
          <>
            {date === today ? (
              <Button asChild variant="ghost" size="sm">
                <Link href={`/plan?date=${addDays(today, 1)}`}>Plan tomorrow</Link>
              </Button>
            ) : (
              <Button asChild variant="ghost" size="sm">
                <Link href="/plan">Back to today</Link>
              </Button>
            )}
            <Button asChild variant={evening ? "primary" : "secondary"} size="sm">
              <Link href="/plan/shutdown">
                <Moon /> Shut down
              </Link>
            </Button>
          </>
        }
      />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <PlanBoard
          key={date}
          date={date}
          today={today}
          candidates={data.candidates}
          initialTop={data.top}
          initialIntention={data.plan?.intention ?? null}
          plannedAt={data.plan?.planned_at ?? null}
          free={data.free}
          blockedTaskIds={data.blockedTaskIds}
        />
        <aside className="flex flex-col gap-4">
          <Panel className="p-4">
            <SectionHeading title="The day" detail={`${clock(data.window.start)}–${clock(data.window.end)}`} className="mb-3" />
            {allDay.length > 0 && (
              <ul className="mb-3 flex flex-col gap-1">
                {allDay.map((b) => (
                  <li key={b.key} className="truncate rounded bg-surface-2 px-2 py-1 text-[12px] text-ink-2">
                    All day: {b.title}
                  </li>
                ))}
              </ul>
            )}
            {timeline.length === 0 ? (
              <p className="text-[13px] text-ink-3">{date === today && data.window.start >= data.window.end ? "Your day hours are over." : "Nothing scheduled and no free time in your day hours."}</p>
            ) : (
              <ol className="flex flex-col gap-1.5">
                {timeline.map((t) =>
                  t.kind === "event" ? (
                    <li key={t.block.key} className={cn("rounded border-l-2 px-2 py-1.5", t.block.taskId ? "border-brass bg-brass/10" : "border-sky bg-sky/10")}>
                      <p className="truncate text-[13px] text-ink-1">{t.block.title}</p>
                      <p className="font-numeric text-[11px] text-ink-3">
                        {clock(t.block.startMin)}–{clock(t.block.endMin)}
                      </p>
                    </li>
                  ) : (
                    <li key={`free-${t.start}`} className="rounded border border-dashed border-line px-2 py-1.5">
                      <p className="text-[12px] text-ink-3">
                        Free {clock(t.start)}–{clock(t.end)} <span className="font-numeric text-ink-4">({formatDuration(t.end - t.start)})</span>
                      </p>
                    </li>
                  ),
                )}
              </ol>
            )}
            <p className="mt-3 text-[12px] text-ink-4">
              Change your day hours in{" "}
              <Link href="/settings" className="underline underline-offset-4 hover:text-ink-2">
                Settings
              </Link>
              .
            </p>
          </Panel>
          <Panel className="p-4 text-[13px] text-ink-3">
            <p>
              Blocks you add become focus events linked to their task. Move or delete them in the{" "}
              <Link href={`/calendar?view=day&date=${date}`} className="text-ink-2 underline underline-offset-4 hover:text-ink-1">
                calendar
              </Link>
              .
            </p>
          </Panel>
        </aside>
      </div>
    </>
  );
}
