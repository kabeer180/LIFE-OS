import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getViewer } from "@/lib/auth/session";
import { listTimeZones } from "@/lib/time/zone";
import { Wordmark } from "@/components/shell/wordmark";
import { ProfileForm } from "@/components/settings/profile-form";
import { Skeleton } from "@/components/ui/misc";

export const metadata: Metadata = { title: "Set up" };

export default function OnboardingPage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col px-6 py-10">
      <Wordmark />
      <div className="mt-14 space-y-2">
        <h1 className="font-wide text-3xl font-light tracking-tight">Set up your day</h1>
        <p className="text-sm leading-relaxed text-ink-3">
          LifeOS plans around your time zone and waking hours. You can change these later in Settings.
        </p>
      </div>
      <div className="mt-8">
        <Suspense fallback={<Skeleton className="h-80" />}>
          <OnboardingForm />
        </Suspense>
      </div>
    </main>
  );
}

async function OnboardingForm() {
  const viewer = await getViewer();
  if (viewer.profile.onboarded_at) redirect("/home");
  // A Google account brings a name; offer it, but the person confirms it on this form.
  const profile = { ...viewer.profile, display_name: viewer.profile.display_name ?? viewer.providerName };
  return <ProfileForm profile={profile} timeZones={listTimeZones()} intent="onboarding" />;
}
