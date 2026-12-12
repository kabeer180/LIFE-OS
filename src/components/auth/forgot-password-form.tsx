"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { keepValuesOnSubmit } from "@/lib/hooks/keep-values-on-submit";
import { initialActionState } from "@/lib/validation/schemas";
import { requestPasswordReset } from "@/server/actions/account";

export function ForgotPasswordForm() {
  const [state, formAction, pending] = useActionState(requestPasswordReset, initialActionState);
  const e = state.fieldErrors ?? {};
  if (state.ok) {
    return (
      <div role="status" className="space-y-2 rounded-[var(--radius-panel)] border border-line bg-surface-1 p-4 text-sm leading-relaxed text-ink-2">
        <p>{state.message}</p>
        <p className="text-ink-3">Open the link in this same browser. It works once and expires after an hour.</p>
      </div>
    );
  }
  return (
    <form action={formAction} onSubmit={keepValuesOnSubmit(formAction)} className="grid gap-5" noValidate>
      <Field label="Email" htmlFor="email" errors={e.email}>
        <Input id="email" name="email" type="email" autoComplete="email" required autoFocus aria-invalid={!!e.email} />
      </Field>
      {state.message && (
        <p role="alert" className="text-sm text-signal">
          {state.message}
        </p>
      )}
      <Button type="submit" variant="primary" size="lg" disabled={pending}>
        {pending ? "Sending…" : "Send reset link"}
      </Button>
    </form>
  );
}
