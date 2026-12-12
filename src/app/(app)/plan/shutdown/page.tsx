import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { Check } from "lucide-react";
import { getOnboardedViewer } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { dayBoundsUtc, todayInZone } from "@/lib/time/zone";
import { formatDuration } from "@/lib/focus/engine";
import { Button } from "@/components/ui/button";
import { Panel, SectionHeading, Skeleton } from "@/components/ui/misc";
import { PageHeader } from "@/components/common/page-header";
import { ShutdownForm } from "@/components/plan/shutdown-form";

export const metadata: Metadata = { title: "Shut down" };

export default function ShutdownPage() {
  return (
    <div className="mx-auto flex max-w-[1080px] flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <PageHeader
        title="Shut down for the day"
        description="Close open loops, note what went well, and decide where unfinished work goes."
        actions={
          <Button asChild variant="ghost" size="sm">
            <Link href="/plan">Back to plan</Link>
          </Button>
        }
      />
      <Suspense fallback={<Skeleton className="h-[480px]" />}>
        <Shutdown />
      </Suspense>
    </div>
  );
}

async function Shutdown() {
  const viewer = await getOnboardedViewer();
  const tz = viewer.timeZone;
  const today = todayInZone(tz);
  const { start, end } = dayBoundsUtc(today, tz);
  const supabase = await createClient();

  const [planRes, doneRes, openRes, timeRes] = await Promise.all([
    supabase.from("daily_plans").select("top_task_ids, intention, wins, reflection, energy, mood, shutdown_at, planned_at").eq("plan_date", today).maybeSingle(),
    supabase.from("tasks").select("id, title").eq("status", "done").gte("completed_at", start.toISOString()).lt("completed_at", end.toISOString()).order("completed_at"),
    supabase
      .from("tasks")
      .select("id, title, due_date, scheduled_date")
      .in("status", ["todo", "in_progress"])
      .is("parent_task_id", null)
      .or(`due_date.eq.${today},scheduled_date.lte.${today}`)
      .order("due_date", { ascending: true, nullsFirst: false })
      .limit(100),
    supabase.from("time_entries").select("duration_minutes").gte("started_at", start.toISOString()).lt("started_at", end.toISOString()).not("ended_at", "is", null),
  ]);
  if (planRes.error) throw new Error(`Couldn't load your plan: ${planRes.error.message}`);

  const plan = planRes.data;
  const open = openRes.data ?? [];
  const topIds = plan?.top_task_ids ?? [];
  const missingTop = topIds.filter((id) => !open.some((t) => t.id === id));
  let extra: typeof open = [];
  if (missingTop.length) {
    const { data } = await supabase.from("tasks").select("id, title, due_date, scheduled_date").in("id", missingTop).in("status", ["todo", "in_progress"]);
    extra = data ?? [];
  }
  const unfinished = [...extra, ...open];
  const done = doneRes.data ?? [];
  const focus = (timeRes.data ?? []).reduce((s, e) => s + (e.duration_minutes ?? 0), 0);
  const topDone = topIds.filter((id) => done.some((d) => d.id === id)).length;

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <ShutdownForm
        key={plan?.shutdown_at ?? "new"}
        date={today}
        today={today}
        unfinished={unfinished.map((t) => ({ id: t.id, title: t.title, due_date: t.due_date }))}
        initial={{
          wins: plan?.wins ?? null,
          reflection: plan?.reflection ?? null,
          energy: plan?.energy ?? null,
          mood: plan?.mood ?? null,
          shutdown_at: plan?.shutdown_at ?? null,
        }}
      />
      <aside className="flex flex-col gap-4">
        <Panel className="p-4">
          <SectionHeading title="Today" className="mb-3" />
          <dl className="grid grid-cols-2 gap-y-2 text-sm">
            <dt className="text-ink-3">Tasks completed</dt>
            <dd className="font-numeric text-right text-ink-1">{done.length}</dd>
            {topIds.length > 0 && (
              <>
                <dt className="text-ink-3">Top tasks done</dt>
                <dd className="font-numeric text-right text-ink-1">
                  {topDone} of {topIds.length}
                </dd>
              </>
            )}
            <dt className="text-ink-3">Focus time</dt>
            <dd className="font-numeric text-right text-ink-1">{focus ? formatDuration(focus) : "None"}</dd>
          </dl>
          {plan?.intention && <p className="mt-3 border-t border-line pt-3 text-[13px] text-ink-2">Intention: {plan.intention}</p>}
          {plan?.shutdown_at && (
            <p className="mt-3 inline-flex items-center gap-1 text-[12px] text-lume">
              <Check className="size-3.5" /> Day closed
            </p>
          )}
        </Panel>
        {done.length > 0 && (
          <Panel className="p-4">
            <SectionHeading title="Done today" className="mb-2" />
            <ul className="flex flex-col gap-1">
              {done.map((t) => (
                <li key={t.id} className="flex items-center gap-2 text-[13px] text-ink-2">
                  <Check className="size-3.5 shrink-0 text-lume" />
                  <span className="truncate">{t.title}</span>
                </li>
              ))}
            </ul>
          </Panel>
        )}
      </aside>
    </div>
  );
}
