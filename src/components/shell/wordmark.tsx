import { cn } from "@/lib/utils";

export function DialGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={cn("size-5", className)}>
      <circle cx="12" cy="12" r="9" fill="none" stroke="var(--color-line-strong)" strokeWidth="1.6" />
      <path d="M12 12V5" stroke="var(--color-brass)" strokeWidth="2" strokeLinecap="round" />
      <path d="M12 12l5 3" stroke="var(--color-lume)" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <DialGlyph />
      <span className="font-wide text-[17px] font-semibold tracking-tight text-ink-1">LifeOS</span>
    </span>
  );
}
