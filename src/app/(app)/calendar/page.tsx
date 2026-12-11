import { Suspense } from "react";
import type { Metadata } from "next";
import { getOnboardedViewer } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { addDays, dayBoundsUtc, formatClock, getZonedParts, relativeDayLabel, toDateString, todayInZone } from "@/lib/time/zone";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { PageHeader } from "@/components/common/page-header";
import { DeleteButton } from "@/components/common/delete-button";
import { CaptureButton } from "@/components/home/capture-button";

export const metadata: Metadata = { title: "Calendar" };

const CATEGORY_LABEL: Record<string, string> = {
  class: "Class",
  exam: "Exam",
  meeting: "Meeting",
  focus: "Focus block",
  personal: "Personal",
  deadline: "Deadline",
  workout: "Workout",
  other: "Event",
};

export default function CalendarPage() {
  return (
    <div className="mx-auto flex max-w-[960px] flex-col gap-8 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <PageHeader
        title="Calendar"
        description="Your next two weeks as an agenda. Month and week views, recurring events and Google Calendar sync arrive in phases 2 and 5."
        actions={<CaptureButton kind="event" label="New event" variant="primary" size="md" />}
      />
      <Suspense fallback={<Skeleton className="h-96" />}>
        <Agenda />
      </Suspense>
    </div>
  );
}

async function Agenda() {
  const viewer = await getOnboardedViewer();
  const tz = viewer.timeZone;
  const today = todayInZone(tz);
  const start = dayBoundsUtc(today, tz).start;
  const end = dayBoundsUtc(addDays(today, 14), tz).end;
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("calendar_events")
    .select("id, title, category, location, starts_at, ends_at, all_day")
    .lt("starts_at", end.toISOString())
    .gt("ends_at", start.toISOString())
    .order("starts_at", { ascending: true })
    .limit(300);
  if (error) throw new Error(error.message);

  if (!data.length) {
    return (
      <EmptyState
        title="Nothing on your calendar for the next two weeks."
        body="Add classes, exams and focus blocks. They appear on your Home timeline and shape your focus recommendation."
        action={<CaptureButton kind="event" label="Add an event" />}
      />
    );
  }

  const byDay = new Map<string, typeof data>();
  for (const e of data) {
    const p = getZonedParts(new Date(e.starts_at), tz);
    const key = Date.parse(e.starts_at) < start.getTime() ? today : toDateString(p.year, p.month, p.day);
    byDay.set(key, [...(byDay.get(key) ?? []), e]);
  }

  return (
    <div className="flex flex-col gap-7">
      {[...byDay.entries()].map(([day, events]) => (
        <section key={day} aria-labelledby={`day-${day}`}>
          <h3 id={`day-${day}`} className="mb-2 text-[15px] font-semibold text-ink-1">
            {relativeDayLabel(day, today)}
          </h3>
          <ul className="divide-y divide-line border-y border-line">
            {events.map((e) => (
              <li key={e.id} className="flex items-center gap-4 py-3">
                <span className="font-numeric w-28 shrink-0 text-[13px] text-ink-2">
                  {e.all_day ? "All day" : `${formatClock(new Date(e.starts_at), tz)}–${formatClock(new Date(e.ends_at), tz)}`}
                </span>
                <span aria-hidden className={e.category === "exam" || e.category === "deadline" ? "h-8 w-[3px] rounded-full bg-signal" : "h-8 w-[3px] rounded-full bg-sky"} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm text-ink-1">{e.title}</p>
                  <p className="truncate text-[12px] text-ink-3">
                    {CATEGORY_LABEL[e.category] ?? "Event"}
                    {e.location ? `, ${e.location}` : ""}
                  </p>
                </div>
                <DeleteButton kind="event" id={e.id} title={e.title} />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
