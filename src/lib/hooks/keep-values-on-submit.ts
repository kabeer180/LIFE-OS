"use client";

import { startTransition, type FormEvent } from "react";

/**
 * React resets a form after its action runs, which would wipe what the user
 * typed when the server rejects it. Submitting through onSubmit keeps the
 * values in place; `action` stays on the form for browsers without JavaScript.
 */
export function keepValuesOnSubmit(dispatch: (formData: FormData) => void) {
  return (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const formData = new FormData(event.currentTarget, submitter);
    startTransition(() => dispatch(formData));
  };
}
