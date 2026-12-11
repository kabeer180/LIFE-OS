import { createClient } from "@/lib/supabase/server";
import { getViewer } from "@/lib/auth/session";
import { NotificationsMenu, TimerPill, UserMenu } from "./status-controls";

/** Server part of the top bar: running timer, notifications and account menu. */
export async function TopbarStatus() {
  const viewer = await getViewer();
  const supabase = await createClient();

  const [notifs, unread, timer] = await Promise.all([
    supabase.from("notifications").select("id, title, body, link, created_at, read_at").order("created_at", { ascending: false }).limit(20),
    supabase.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null),
    supabase.from("time_entries").select("id, started_at, task:tasks(title)").is("ended_at", null).maybeSingle(),
  ]);

  const name = viewer.profile.display_name ?? viewer.email ?? "You";
  return (
    <>
      {timer.data && (
        <TimerPill
          timer={{
            id: timer.data.id,
            started_at: timer.data.started_at,
            task_title: (timer.data.task as { title: string } | null)?.title ?? null,
          }}
        />
      )}
      <NotificationsMenu items={notifs.data ?? []} unread={unread.count ?? 0} />
      <UserMenu name={name} email={viewer.email} />
    </>
  );
}
