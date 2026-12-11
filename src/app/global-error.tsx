"use client";

import "./globals.css";
import { ErrorPanel } from "@/components/common/error-panel";

export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="en" className="bg-canvas text-ink-1">
      <body className="grid min-h-dvh place-items-center px-6 font-sans antialiased">
        <title>LifeOS</title>
        <ErrorPanel error={error} retry={retry} />
      </body>
    </html>
  );
}
