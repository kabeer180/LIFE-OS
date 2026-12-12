import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { getOnboardedViewer, firstName } from "@/lib/auth/session";
import { getHomeData, type HomeData, type UpcomingItem } from "@/server/queries/home";
import { composeBrief } from "@/lib/brief";
import { addDays, formatClock, formatLongDate, getZonedParts, greetingForHour, relativeDayLabel, shortTime } from "@/lib/time/zone";
import { formatDuration } from "@/lib/focus/engine";
import { cn, pluralize } from "@/lib/utils";
import { EmptyState, Panel, PriorityMark, SectionHeading, Skeleton } from "@/components/ui/misc";
import { ProgressRing } from "@/components/ui/progress-ring";
import { DayRibbon } from "@/components/home/day-ribbon";
import { FocusNow } from "@/components/home/focus-now";
import { HabitToggle } from "@/components/home/habit-toggle";
import { LiveClock } from "@/components/home/live-clock";
import { TaskCheck } from "@/components/home/task-check";
import { CaptureButton } from "@/components/home/capture-button";
import { buttonVariants } from "@/components/ui/button";

export const metadata: Metadata = { title: "Home" };

export default function HomePage() {
  return (
    <Suspense fallback={<HomeSkeleton />}>
      <HomeContent />
    </Suspense>
  );
}

async function HomeContent() {
  const viewer = await getOnboardedViewer();
  const data = await getHomeData(viewer);
  const tz = viewer.timeZone;
  const now = new Date(data.nowIso);
  const hour = getZonedParts(now, tz).hour;

  const habitsDue = data.habits.filter((h) => h.dueToday);
  const brief = composeBrief({
    dueToday: data.dueTodayCount,
    overdue: data.overdueCount,
    completedToday: data.completedToday.length,
    eventsToday: data.ribbon.events.length + data.ribbon.allDay.length,
    nextEvent: data.nextEvent,
    trackedMinutesToday: data.trackedMinutesToday,
    habitsDue: habitsDue.length,
    habitsDone: habitsDue.filter((h) => h.doneToday).length,
    focusTitle: data.focus.pick?.task.title ?? null,
  });

  return (
    <div className="mx-auto flex max-w-[1240px] flex-col gap-8 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      {/* Greeting */}
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <h2 className="font-wide text-3xl font-light tracking-tight text-ink-1 sm:text-[40px]">
          {greetingForHour(hour)}, <span className="font-medium">{firstName(viewer)}</span>
        </h2>
        <p className="flex items-baseline gap-3 text-sm text-ink-3">
          <span>{formatLongDate(now, tz)}</span>
          <span className="text-lg text-ink-1">
            <LiveClock timeZone={tz} initial={formatClock(now, tz)} />
          </span>
        </p>
      </header>

      {/* The day */}
      <DayRibbon
        timeZone={tz}
        dayStartMin={data.dayStartMin}
        dayEndMin={data.dayEndMin}
        initialNowMinutes={data.nowMinutes}
        events={data.ribbon.events}
        deadlines={data.ribbon.deadlines}
        tracked={data.ribbon.tracked}
        allDay={data.ribbon.allDay}
      />

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <FocusNow
            focus={data.focus}
            timerRunning={!!data.runningTimer}
            runningTaskId={data.runningTimer?.task_id ?? null}
            nextEvent={data.nextEvent}
          />
        </div>
        <div className="flex flex-col gap-6 lg:col-span-5">
          <PlanCard plan={data.plan} evening={hour >= 17} tomorrow={addDays(data.today, 1)} />
          <TodayProgress data={data} />
          <Panel className="p-5">
            <SectionHeading title="Daily brief" />
            <ul className="mt-3 space-y-1.5 text-sm leading-relaxed text-ink-2">
              {brief.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
            <p className="mt-3 text-[12px] text-ink-4">
              Built from your tasks, calendar and habits. Written briefings from Jarvis arrive in phase 3.
            </p>
          </Panel>
        </div>
      </div>

      <div className="grid gap-x-6 gap-y-8 lg:grid-cols-12">
        <section aria-labelledby="priorities-heading" className="lg:col-span-7">
          <SectionHeading
            id="priorities-heading"
            title="Today’s priorities"
            detail={data.priorities.length ? pluralize(data.priorities.length, "task") : undefined}
            action={
              <Link href="/tasks" className="text-[13px] text-ink-3 hover:text-ink-1">
                All tasks
              </Link>
            }
          />
          {data.priorities.length === 0 ? (
            <EmptyState
              title="No tasks due or planned for today."
              body="Tasks due today, overdue tasks and tasks you planned for today show up here, highest priority first."
              action={<CaptureButton kind="task" label="Add a task" />}
            />
          ) : (
            <ul className="mt-3 divide-y divide-line border-y border-line">
              {data.priorities.map((t) => {
                const overdue = t.due_date !== null && t.due_date < data.today;
                return (
                  <li key={t.id} className="flex items-center gap-3 py-2.5">
                    <TaskCheck id={t.id} title={t.title} done={false} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm text-ink-1">{t.title}</p>
                      {t.project_name && <p className="truncate text-[12px] text-ink-3">{t.project_name}</p>}
                    </div>
                    <PriorityMark priority={t.priority} />
                    <span className={cn("font-numeric w-24 shrink-0 text-right text-[12px]", overdue ? "text-signal" : "text-ink-3")}>
                      {t.due_date
                        ? `${relativeDayLabel(t.due_date, data.today)}${t.due_time ? ` ${shortTime(t.due_time)}` : ""}`
                        : "Planned"}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="lg:col-span-5">
          <SectionHeading title="Next 7 days" />
          {data.upcoming.length === 0 ? (
            <EmptyState
              title="Nothing scheduled in the next week."
              body="Upcoming deadlines and calendar events appear here."
              action={<CaptureButton kind="event" label="Add an event" />}
            />
          ) : (
            <UpcomingList items={data.upcoming} today={data.today} />
          )}
        </section>
      </div>

      <div className="grid gap-x-6 gap-y-8 md:grid-cols-2 lg:grid-cols-3">
        <section>
          <SectionHeading
            title="Active goals and projects"
            action={
              <Link href="/goals" className="text-[13px] text-ink-3 hover:text-ink-1">
                All goals
              </Link>
            }
          />
          {data.goals.length === 0 && data.projects.length === 0 ? (
            <EmptyState
              title="No active goals or projects yet."
              body="Set a goal or start a project and its progress will show here."
              action={
                <Link href="/goals" className="text-[13px] text-brass hover:text-brass-strong">
                  Set a goal
                </Link>
              }
            />
          ) : (
            <ul className="mt-3 space-y-3">
              {data.goals.map((g) => (
                <ProgressRow
                  key={g.id}
                  href={`/goals/${g.id}`}
                  title={g.title}
                  value={g.progress}
                  meta={g.target_date ? `by ${relativeDayLabel(g.target_date, data.today).toLowerCase()}` : g.basis}
                  warning={g.stalled !== null ? `No progress for ${g.stalled} days` : undefined}
                />
              ))}
              {data.projects.map((p) => (
                <ProgressRow key={p.id} href={`/projects/${p.id}`} title={p.name} value={p.progress} meta={p.basis} />
              ))}
            </ul>
          )}
        </section>

        <section>
          <SectionHeading
            title="Habits today"
            detail={habitsDue.length ? `${habitsDue.filter((h) => h.doneToday).length}/${habitsDue.length}` : undefined}
            action={
              <Link href="/habits" className="text-[13px] text-ink-3 hover:text-ink-1">
                All habits
              </Link>
            }
          />
          {habitsDue.length === 0 ? (
            <EmptyState
              title={data.habits.length ? "No habits scheduled for today." : "No habits yet."}
              body={data.habits.length ? undefined : "Add a habit and you can tick it off right here each day."}
              action={
                data.habits.length ? undefined : (
                  <Link href="/habits" className="text-[13px] text-brass hover:text-brass-strong">
                    Add a habit
                  </Link>
                )
              }
            />
          ) : (
            <div className="mt-2 -mx-2">
              {habitsDue.map((h) => (
                <HabitToggle key={h.id} id={h.id} name={h.name} done={h.doneToday} detail={h.detail} />
              ))}
            </div>
          )}
        </section>

        <section>
          <SectionHeading
            title="Recent notes"
            action={
              <Link href="/brain" className="text-[13px] text-ink-3 hover:text-ink-1">
                Second brain
              </Link>
            }
          />
          {data.notes.length === 0 ? (
            <EmptyState title="Your vault is empty." body="Save notes, ideas and links. They become searchable in your second brain." action={<CaptureButton kind="note" label="Save a note" />} />
          ) : (
            <ul className="mt-3 space-y-2.5">
              {data.notes.map((n) => (
                <li key={n.id} className="flex items-baseline gap-2">
                  <span aria-hidden className="size-1.5 shrink-0 translate-y-[-2px] rounded-full bg-iris" />
                  <Link href={`/brain?q=${encodeURIComponent(n.title)}`} className="truncate text-sm text-ink-1 hover:underline">
                    {n.title}
                  </Link>
                  <span className="ml-auto shrink-0 text-[12px] capitalize text-ink-3">{n.kind}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

function PlanCard({ plan, evening, tomorrow }: { plan: HomeData["plan"]; evening: boolean; tomorrow: string }) {
  if (!plan.planned) {
    return (
      <Panel className="flex flex-col gap-3 p-5">
        <SectionHeading title="Today’s plan" />
        <p className="text-sm leading-relaxed text-ink-2">
          {evening ? "You didn’t plan today. You can still close the day, or get tomorrow ready." : "Pick up to five tasks that would make today a good day, and block time for them."}
        </p>
        <div className="flex flex-wrap gap-2">
          {evening ? (
            <>
              <Link href="/plan/shutdown" className={buttonVariants({ variant: "primary", size: "sm" })}>
                Shut down the day
              </Link>
              <Link href={`/plan?date=${tomorrow}`} className={buttonVariants({ variant: "secondary", size: "sm" })}>
                Plan tomorrow
              </Link>
            </>
          ) : (
            <Link href="/plan" className={buttonVariants({ variant: "primary", size: "sm" })}>
              Plan your day
            </Link>
          )}
        </div>
      </Panel>
    );
  }
  const done = plan.top.filter((t) => t.done).length;
  return (
    <Panel className="flex flex-col gap-3 p-5">
      <SectionHeading
        title="Today’s plan"
        detail={plan.top.length ? `${done}/${plan.top.length}` : undefined}
        action={
          <Link href="/plan" className="text-[13px] text-ink-3 hover:text-ink-1">
            Edit plan
          </Link>
        }
      />
      {plan.intention && <p className="border-l-2 border-brass/60 pl-3 text-sm italic text-ink-2">{plan.intention}</p>}
      {plan.top.length === 0 ? (
        <p className="text-sm text-ink-3">No top tasks chosen. Your intention is set.</p>
      ) : (
        <ol className="flex flex-col gap-1.5">
          {plan.top.map((t) => (
            <li key={t.id} className="flex items-center gap-3">
              <TaskCheck id={t.id} title={t.title} done={t.done} size="sm" />
              <Link href={`/tasks/${t.id}`} className={cn("min-w-0 truncate text-sm hover:underline", t.done ? "text-ink-3 line-through" : "text-ink-1")}>
                {t.title}
              </Link>
            </li>
          ))}
        </ol>
      )}
      {evening && !plan.shutDown && (
        <Link href="/plan/shutdown" className={cn(buttonVariants({ variant: "secondary", size: "sm" }), "w-fit")}>
          Shut down the day
        </Link>
      )}
      {plan.shutDown && <p className="text-[12px] text-lume">Day closed. Nice work.</p>}
    </Panel>
  );
}

function TodayProgress({ data }: { data: HomeData }) {
  const { done, total } = data.completion;
  return (
    <Panel className="flex items-center gap-5 p-5">
      <ProgressRing value={total ? done / total : 0} label={`${done} of ${total} tasks for today done`}>
        <div className="text-center">
          <p className="font-numeric text-2xl text-ink-1">
            {done}
            <span className="text-ink-4">/{total}</span>
          </p>
          <p className="text-[11px] text-ink-3">done</p>
        </div>
      </ProgressRing>
      <dl className="grid flex-1 grid-cols-2 gap-x-4 gap-y-3">
        <Stat label="Overdue" value={String(data.overdueCount)} tone={data.overdueCount ? "signal" : undefined} />
        <Stat label="Due today" value={String(data.dueTodayCount)} />
        <Stat label="Focus tracked" value={data.trackedMinutesToday ? formatDuration(data.trackedMinutesToday) : "0 min"} />
        <Stat label="Open tasks" value={String(data.openTasks.length)} />
      </dl>
    </Panel>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: "signal" }) {
  return (
    <div>
      <dt className="text-[12px] text-ink-3">{label}</dt>
      <dd className={cn("font-numeric text-lg", tone === "signal" ? "text-signal" : "text-ink-1")}>{value}</dd>
    </div>
  );
}

function ProgressRow({ title, value, meta, href, warning }: { title: string; value: number | null; meta: string; href: string; warning?: string }) {
  return (
    <li className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-3">
        <Link href={href} className="truncate text-sm text-ink-1 hover:underline">
          {title}
        </Link>
        <p className="shrink-0 text-[12px] text-ink-3">{value === null ? meta : `${Math.round(value * 100)}%`}</p>
      </div>
      {warning && <p className="text-[12px] text-brass">{warning}</p>}
      <div className="h-1 overflow-hidden rounded-full bg-surface-3">
        <div className="h-full rounded-full bg-lume" style={{ width: `${Math.round((value ?? 0) * 100)}%` }} />
      </div>
    </li>
  );
}

function UpcomingList({ items, today }: { items: UpcomingItem[]; today: string }) {
  const groups = new Map<string, UpcomingItem[]>();
  for (const item of items) groups.set(item.date, [...(groups.get(item.date) ?? []), item]);
  return (
    <div className="mt-3 space-y-4">
      {[...groups.entries()].map(([date, list]) => (
        <div key={date}>
          <p className="mb-1.5 text-[12px] font-medium text-ink-3">{relativeDayLabel(date, today)}</p>
          <ul className="space-y-1.5">
            {list.map((item) => (
              <li key={`${item.kind}-${item.id}`} className="flex items-center gap-2.5 text-sm">
                <span
                  aria-hidden
                  className={cn("h-3.5 w-[3px] shrink-0 rounded-full", item.kind === "event" ? "bg-sky" : "bg-brass")}
                />
                <span className="truncate text-ink-1">{item.title}</span>
                <span className="font-numeric ml-auto shrink-0 text-[12px] text-ink-3">
                  {item.kind === "event" ? (item.allDay ? "All day" : item.time) : item.time ? `Due ${item.time}` : "Due"}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

function HomeSkeleton() {
  return (
    <div className="mx-auto flex max-w-[1240px] flex-col gap-8 px-4 py-6 sm:px-6 lg:px-8 lg:py-8" aria-busy="true" aria-label="Loading your day">
      <Skeleton className="h-10 w-80" />
      <Skeleton className="h-[124px] w-full" />
      <div className="grid gap-6 lg:grid-cols-12">
        <Skeleton className="h-72 lg:col-span-7" />
        <div className="flex flex-col gap-6 lg:col-span-5">
          <Skeleton className="h-36" />
          <Skeleton className="h-32" />
        </div>
      </div>
    </div>
  );
}
