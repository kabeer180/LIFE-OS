"use client";

import * as React from "react";
import { useActionState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Textarea } from "@/components/ui/field";
import { keepValuesOnSubmit } from "@/lib/hooks/keep-values-on-submit";
import { initialActionState } from "@/lib/validation/schemas";
import { cn } from "@/lib/utils";
import { saveWeeklyReview } from "@/server/actions/reviews";

export function ReviewForm({
  weekStart,
  initial,
}: {
  weekStart: string;
  initial: { went_well: string | null; to_improve: string | null; next_focus: string | null; completed_at: string | null };
}) {
  const [state, formAction, pending] = useActionState(saveWeeklyReview, initialActionState);
  const e = state.fieldErrors ?? {};
  React.useEffect(() => {
    if (state.ok && state.message) toast.success(state.message);
  }, [state]);
  return (
    <form action={formAction} onSubmit={keepValuesOnSubmit(formAction)} className="grid gap-4" noValidate>
      <input type="hidden" name="week_start" value={weekStart} />
      <Field label="What went well this week?" htmlFor="review-well" errors={e.went_well}>
        <Textarea id="review-well" name="went_well" defaultValue={initial.went_well ?? ""} rows={4} maxLength={3000} />
      </Field>
      <Field label="What didn't, and what will you change?" htmlFor="review-improve" errors={e.to_improve}>
        <Textarea id="review-improve" name="to_improve" defaultValue={initial.to_improve ?? ""} rows={4} maxLength={3000} />
      </Field>
      <Field label="Focus for next week" htmlFor="review-focus" errors={e.next_focus} hint="One or two things that would make next week a success.">
        <Textarea id="review-focus" name="next_focus" defaultValue={initial.next_focus ?? ""} rows={2} className="min-h-16" maxLength={1000} />
      </Field>
      <div className="flex items-center justify-between gap-3">
        <p role="status" className={cn("text-[13px]", state.message && !state.ok ? "text-signal" : "text-transparent")}>
          {state.message && !state.ok ? state.message : "."}
        </p>
        <Button type="submit" variant="primary" disabled={pending}>
          {pending ? "Saving…" : initial.completed_at ? "Update review" : "Save review"}
        </Button>
      </div>
    </form>
  );
}
