import { createClient } from "@/lib/supabase/server";
import { getViewer } from "@/lib/auth/session";
import { todayInZone } from "@/lib/time/zone";
import { QuickCapture } from "./quick-capture";

/** Loads the data the capture dialog needs (projects, today's date in the user's zone). */
export async function QuickCaptureLoader() {
  const viewer = await getViewer();
  const supabase = await createClient();
  const { data } = await supabase
    .from("projects")
    .select("id, name")
    .in("status", ["planning", "active"])
    .order("name", { ascending: true });
  return <QuickCapture projects={data ?? []} today={todayInZone(viewer.timeZone)} />;
}
