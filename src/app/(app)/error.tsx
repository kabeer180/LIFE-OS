"use client";

import { ErrorPanel } from "@/components/common/error-panel";

export default function AppError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <div className="grid min-h-[60dvh] place-items-center px-6">
      <ErrorPanel error={error} retry={retry} />
    </div>
  );
}
