"use client";

import * as React from "react";
import { useActionState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { useDetectedTimeZone } from "@/lib/hooks/use-detected-time-zone";
import { initialActionState } from "@/lib/validation/schemas";
import { saveProfile } from "@/server/actions/profile";
import { keepValuesOnSubmit } from "@/lib/hooks/keep-values-on-submit";

type Profile = {
  display_name: string | null;
  timezone: string;
  currency: string;
  day_starts_at: string;
  day_ends_at: string;
  week_starts_on?: number;
};

const CURRENCIES = ["INR", "USD", "EUR", "GBP", "CAD", "AUD", "SGD", "AED", "JPY"];

export function ProfileForm({
  profile,
  timeZones,
  intent,
}: {
  profile: Profile;
  timeZones: string[];
  intent: "onboarding" | "settings";
}) {
  const [state, action, pending] = useActionState(saveProfile, initialActionState);
  const detectedTz = useDetectedTimeZone();
  const e = state.fieldErrors ?? {};

  React.useEffect(() => {
    if (state.ok && state.message) toast.success(state.message);
  }, [state]);

  const tzDefault = intent === "onboarding" && profile.timezone === "UTC" && detectedTz ? detectedTz : profile.timezone;
  const currencies = CURRENCIES.includes(profile.currency) ? CURRENCIES : [profile.currency, ...CURRENCIES];

  return (
    <form action={action} onSubmit={keepValuesOnSubmit(action)} className="grid gap-5" noValidate>
      <input type="hidden" name="intent" value={intent} />
      <Field label="Name" htmlFor="display_name" errors={e.display_name}>
        <Input id="display_name" name="display_name" defaultValue={profile.display_name ?? ""} required aria-invalid={!!e.display_name} />
      </Field>
      <Field
        label="Time zone"
        htmlFor="timezone"
        errors={e.timezone}
        hint="Used for “today”, deadlines and your daily timeline."
      >
        <Select id="timezone" name="timezone" key={tzDefault} defaultValue={tzDefault}>
          {timeZones.map((tz) => (
            <option key={tz} value={tz}>
              {tz.replaceAll("_", " ")}
            </option>
          ))}
        </Select>
      </Field>
      <div className="grid grid-cols-3 gap-3">
        <Field label="Day starts" htmlFor="day_starts_at" errors={e.day_starts_at}>
          <Input id="day_starts_at" name="day_starts_at" type="time" defaultValue={profile.day_starts_at.slice(0, 5)} />
        </Field>
        <Field label="Day ends" htmlFor="day_ends_at" errors={e.day_ends_at}>
          <Input id="day_ends_at" name="day_ends_at" type="time" defaultValue={profile.day_ends_at.slice(0, 5)} />
        </Field>
        <Field label="Currency" htmlFor="currency" errors={e.currency}>
          <Select id="currency" name="currency" defaultValue={profile.currency}>
            {currencies.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      {intent === "settings" && (
        <Field label="Week starts on" htmlFor="week_starts_on" errors={e.week_starts_on} hint="Used by weekly habits, the weekly review and “next week”.">
          <Select id="week_starts_on" name="week_starts_on" defaultValue={String(profile.week_starts_on ?? 1)} className="w-48">
            <option value="1">Monday</option>
            <option value="0">Sunday</option>
            <option value="6">Saturday</option>
          </Select>
        </Field>
      )}
      {state.message && !state.ok && (
        <p role="alert" className="text-sm text-signal">
          {state.message}
        </p>
      )}
      <div>
        <Button type="submit" variant="primary" size={intent === "onboarding" ? "lg" : "md"} disabled={pending}>
          {pending ? "Saving…" : intent === "onboarding" ? "Open my LifeOS" : "Save changes"}
        </Button>
      </div>
    </form>
  );
}
