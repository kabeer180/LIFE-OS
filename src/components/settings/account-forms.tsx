"use client";

import * as React from "react";
import { useActionState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { keepValuesOnSubmit } from "@/lib/hooks/keep-values-on-submit";
import { initialActionState } from "@/lib/validation/schemas";
import { updateEmail, updatePassword } from "@/server/actions/account";

/** Change the account password. `mode="reset"` is used after a reset email link. */
export function PasswordForm({ mode = "change" }: { mode?: "change" | "reset" }) {
  const [state, formAction, pending] = useActionState(updatePassword, initialActionState);
  const formRef = React.useRef<HTMLFormElement>(null);
  const e = state.fieldErrors ?? {};
  React.useEffect(() => {
    if (state.ok) {
      toast.success(state.message ?? "Password changed.");
      formRef.current?.reset();
    }
  }, [state]);

  return (
    <form ref={formRef} action={formAction} onSubmit={keepValuesOnSubmit(formAction)} className="grid gap-4" noValidate>
      <input type="hidden" name="mode" value={mode} />
      {mode === "change" && (
        <Field label="Current password" htmlFor="current-password" errors={e.current}>
          <Input id="current-password" name="current" type="password" autoComplete="current-password" aria-invalid={!!e.current} />
        </Field>
      )}
      <Field label="New password" htmlFor="new-password" errors={e.password} hint="At least 8 characters.">
        <Input id="new-password" name="password" type="password" autoComplete="new-password" aria-invalid={!!e.password} />
      </Field>
      <Field label="Repeat new password" htmlFor="confirm-password" errors={e.confirm}>
        <Input id="confirm-password" name="confirm" type="password" autoComplete="new-password" aria-invalid={!!e.confirm} />
      </Field>
      {!state.ok && state.message && (
        <p role="alert" className="text-sm text-signal">
          {state.message}
        </p>
      )}
      <div>
        <Button type="submit" variant={mode === "reset" ? "primary" : "secondary"} disabled={pending}>
          {pending ? "Saving…" : mode === "reset" ? "Set new password" : "Change password"}
        </Button>
      </div>
    </form>
  );
}

export function EmailForm({ current }: { current: string | null }) {
  const [state, formAction, pending] = useActionState(updateEmail, initialActionState);
  const e = state.fieldErrors ?? {};
  return (
    <form action={formAction} onSubmit={keepValuesOnSubmit(formAction)} className="grid gap-4" noValidate>
      <Field label="New email" htmlFor="new-email" errors={e.email} hint={current ? `Currently ${current}.` : undefined}>
        <Input id="new-email" name="email" type="email" autoComplete="email" aria-invalid={!!e.email} />
      </Field>
      {state.message && (
        <p role={state.ok ? "status" : "alert"} className={state.ok ? "text-sm text-lume" : "text-sm text-signal"}>
          {state.message}
        </p>
      )}
      <div>
        <Button type="submit" variant="secondary" disabled={pending}>
          {pending ? "Sending…" : "Send confirmation link"}
        </Button>
      </div>
    </form>
  );
}
