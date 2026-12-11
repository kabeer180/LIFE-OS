"use client";

import * as React from "react";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { useDetectedTimeZone } from "@/lib/hooks/use-detected-time-zone";
import { initialActionState } from "@/lib/validation/schemas";
import { signIn, signUp } from "@/server/actions/auth";
import { keepValuesOnSubmit } from "@/lib/hooks/keep-values-on-submit";

export function SignInForm({ next }: { next?: string }) {
  const [state, action, pending] = useActionState(signIn, initialActionState);
  const e = state.fieldErrors ?? {};
  return (
    <form action={action} onSubmit={keepValuesOnSubmit(action)} className="grid gap-4" noValidate>
      <input type="hidden" name="next" value={next ?? "/home"} />
      <Field label="Email" htmlFor="email" errors={e.email}>
        <Input id="email" name="email" type="email" autoComplete="email" required autoFocus aria-invalid={!!e.email} />
      </Field>
      <Field label="Password" htmlFor="password" errors={e.password}>
        <Input id="password" name="password" type="password" autoComplete="current-password" required aria-invalid={!!e.password} />
      </Field>
      {state.message && (
        <p role="alert" className="text-sm text-signal">
          {state.message}
        </p>
      )}
      <Button type="submit" variant="primary" size="lg" disabled={pending}>
        {pending ? "Signing in…" : "Sign in"}
      </Button>
    </form>
  );
}

export function SignUpForm() {
  const [state, action, pending] = useActionState(signUp, initialActionState);
  const tz = useDetectedTimeZone() ?? "UTC";
  const e = state.fieldErrors ?? {};

  if (state.ok) {
    return (
      <div role="status" className="space-y-2 rounded-[var(--radius-panel)] border border-lume/30 bg-lume/5 p-4">
        <p className="text-sm font-medium text-lume">Almost there</p>
        <p className="text-sm text-ink-2">{state.message}</p>
      </div>
    );
  }

  return (
    <form action={action} onSubmit={keepValuesOnSubmit(action)} className="grid gap-4" noValidate>
      <input type="hidden" name="timezone" value={tz} />
      <Field label="What should LifeOS call you?" htmlFor="display_name" errors={e.display_name}>
        <Input id="display_name" name="display_name" autoComplete="given-name" required autoFocus aria-invalid={!!e.display_name} />
      </Field>
      <Field label="Email" htmlFor="email" errors={e.email}>
        <Input id="email" name="email" type="email" autoComplete="email" required aria-invalid={!!e.email} />
      </Field>
      <Field label="Password" htmlFor="password" errors={e.password} hint="At least 8 characters.">
        <Input id="password" name="password" type="password" autoComplete="new-password" required aria-invalid={!!e.password} />
      </Field>
      {state.message && (
        <p role="alert" className="text-sm text-signal">
          {state.message}
        </p>
      )}
      <Button type="submit" variant="primary" size="lg" disabled={pending}>
        {pending ? "Creating your account…" : "Create account"}
      </Button>
    </form>
  );
}
