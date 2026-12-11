"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";

/** Shared fallback for route error boundaries. Shows the error id, never server internals. */
export function ErrorPanel({ error, retry }: { error: unknown; retry: () => void }) {
  React.useEffect(() => {
    console.error(error);
  }, [error]);
  const digest = error instanceof Error && "digest" in error ? String((error as Error & { digest?: string }).digest ?? "") : "";

  return (
    <div role="alert" className="max-w-md space-y-3">
      <h2 className="text-xl font-semibold text-ink-1">This page couldn’t load.</h2>
      <p className="text-sm leading-relaxed text-ink-3">
        LifeOS couldn’t reach your data. Check your connection and try again. If it keeps happening, the database may be
        unavailable or not configured.
      </p>
      {digest && <p className="font-numeric text-[12px] text-ink-4">Error id {digest}</p>}
      <Button variant="secondary" onClick={() => retry()}>
        Try again
      </Button>
    </div>
  );
}
