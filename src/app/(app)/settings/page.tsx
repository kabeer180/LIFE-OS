import { Suspense } from "react";
import type { Metadata } from "next";
import { Download, LogOut } from "lucide-react";
import { getOnboardedViewer } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { getAiConfigStatus } from "@/lib/env";
import { formatClock, listTimeZones, relativeDayLabel, todayInZone, getZonedParts, toDateString } from "@/lib/time/zone";
import { signOut } from "@/server/actions/auth";
import { describeActivity } from "@/lib/activity-labels";
import { Button } from "@/components/ui/button";
import { Panel, Skeleton } from "@/components/ui/misc";
import { PageHeader } from "@/components/common/page-header";
import { ProfileForm } from "@/components/settings/profile-form";
import { NotificationSettings } from "@/components/settings/notification-settings";
import { EmailForm, PasswordForm } from "@/components/settings/account-forms";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Settings" };

const ACTOR_LABEL: Record<string, string> = { user: "You", assistant: "Jarvis", automation: "Automation", system: "System" };

export default function SettingsPage() {
  return (
    <div className="mx-auto flex max-w-[960px] flex-col gap-8 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <PageHeader title="Settings" description="Your profile, account, AI configuration and data." />
      <Suspense fallback={<Skeleton className="h-[640px]" />}>
        <SettingsContent />
      </Suspense>
    </div>
  );
}

async function SettingsContent() {
  const viewer = await getOnboardedViewer();
  const ai = getAiConfigStatus();
  const supabase = await createClient();
  const { data: activity, error } = await supabase
    .from("activity_log")
    .select("id, actor, action, summary, created_at")
    .order("created_at", { ascending: false })
    .limit(25);
  if (error) throw new Error(error.message);
  const today = todayInZone(viewer.timeZone);

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="flex flex-col gap-6">
        <Panel className="p-5">
          <SectionTitle id="settings-profile" title="Profile" body="Used to compute your day, deadlines and greetings." />
          <ProfileForm profile={viewer.profile} timeZones={listTimeZones()} intent="settings" />
        </Panel>

        <Panel className="scroll-mt-20 p-5" id="notifications">
          <SectionTitle
            id="settings-notifications"
            title="Notifications"
            body="Reminders and nudges appear in the bell at the top of the screen. Nothing is emailed or sent outside LifeOS."
          />
          <NotificationSettings nudgePlan={viewer.profile.nudge_plan} nudgeShutdown={viewer.profile.nudge_shutdown} />
        </Panel>
      </div>

      <div className="flex flex-col gap-6">
        <Panel className="p-5">
          <SectionTitle id="settings-account" title="Account" />
          <dl className="mb-4 grid grid-cols-[7rem_1fr] gap-y-2 text-sm">
            <dt className="text-ink-3">Email</dt>
            <dd className="truncate text-ink-1">{viewer.email ?? "Not available"}</dd>
            <dt className="text-ink-3">Member since</dt>
            <dd className="text-ink-1">{new Date(viewer.profile.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: viewer.timeZone })}</dd>
          </dl>
          <form action={signOut}>
            <Button type="submit" variant="secondary">
              <LogOut /> Sign out
            </Button>
          </form>
        </Panel>

        <Panel className="p-5">
          <SectionTitle id="settings-password" title="Password" body="If you've forgotten it, sign out and use “Forgot password” on the sign-in page." />
          <PasswordForm />
        </Panel>

        <Panel className="p-5">
          <SectionTitle
            id="settings-email"
            title="Email address"
            body="LifeOS sends a confirmation link. Your email changes only after you open it."
          />
          <EmailForm current={viewer.email} />
        </Panel>

        <Panel className="p-5">
          <SectionTitle
            id="settings-ai"
            title="Jarvis and AI"
            body="Keys live in server environment variables and are never sent to your browser. This page only shows whether each one is set."
          />
          <ul className="divide-y divide-line border-y border-line text-sm">
            <ConfigRow label="Anthropic API key" detail="ANTHROPIC_API_KEY, used by Jarvis in phase 3" ok={ai.anthropic} />
            <ConfigRow label="Embeddings key" detail="VOYAGE_API_KEY or OPENAI_API_KEY, used for semantic search" ok={ai.embeddings} />
            <li className="flex items-center justify-between gap-3 py-2.5">
              <span className="text-ink-2">Model</span>
              <span className="text-ink-1">{ai.model}</span>
            </li>
          </ul>
          <p className="mt-3 text-[13px] leading-relaxed text-ink-3">
            Jarvis is not active in this version. Nothing on your Home screen is written by AI: the focus pick and daily brief are computed from your own tasks and events.
          </p>
        </Panel>

        <Panel className="p-5">
          <SectionTitle
            id="settings-data"
            title="Your data"
            body="Everything you store is private to your account and protected by row-level security. Deleting anything asks for confirmation first."
          />
          <Button asChild variant="secondary">
            <a href="/api/export" download>
              <Download /> Export all data as JSON
            </a>
          </Button>
          <p className="mt-3 text-[13px] leading-relaxed text-ink-3">
            LifeOS never connects to bank accounts or moves money. Finance tracking, when it arrives, is manual entry only.
          </p>
        </Panel>
      </div>

      <Panel className="p-5 lg:col-span-2">
        <SectionTitle id="settings-activity" title="Activity log" body="Every change made in LifeOS is recorded here. The log is append-only." />
        {activity.length === 0 ? (
          <p className="text-sm text-ink-3">No activity yet.</p>
        ) : (
          <ul className="divide-y divide-line border-y border-line">
            {activity.map((a) => {
              const at = new Date(a.created_at);
              const p = getZonedParts(at, viewer.timeZone);
              return (
                <li key={a.id} className="flex items-baseline gap-4 py-2.5 text-sm">
                  <span className="font-numeric w-36 shrink-0 text-[12px] text-ink-3">
                    {relativeDayLabel(toDateString(p.year, p.month, p.day), today)} {formatClock(at, viewer.timeZone)}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-ink-1">{describeActivity(a.action, a.summary)}</span>
                  <span className={cn("shrink-0 text-[12px]", a.actor === "user" ? "text-ink-3" : "text-iris")}>{ACTOR_LABEL[a.actor] ?? a.actor}</span>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
    </div>
  );
}

function SectionTitle({ id, title, body }: { id: string; title: string; body?: string }) {
  return (
    <div className="mb-4 space-y-1">
      <h3 id={id} className="text-[15px] font-semibold text-ink-1">
        {title}
      </h3>
      {body && <p className="text-[13px] leading-relaxed text-ink-3">{body}</p>}
    </div>
  );
}

function ConfigRow({ label, detail, ok }: { label: string; detail: string; ok: boolean }) {
  return (
    <li className="flex items-center justify-between gap-3 py-2.5">
      <span className="min-w-0">
        <span className="block text-ink-2">{label}</span>
        <span className="block text-[12px] leading-snug text-ink-4">{detail}</span>
      </span>
      <span className={cn("flex shrink-0 items-center gap-1.5 text-[13px]", ok ? "text-lume" : "text-ink-3")}>
        <span aria-hidden className={cn("size-1.5 rounded-full", ok ? "bg-lume" : "bg-ink-4")} />
        {ok ? "Configured" : "Not configured"}
      </span>
    </li>
  );
}
