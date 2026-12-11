import { Wordmark } from "@/components/shell/wordmark";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1fr_1.1fr]">
      <div className="flex flex-col px-6 py-8 sm:px-12">
        <Wordmark />
        <div className="flex flex-1 items-center">
          <div className="w-full max-w-sm">{children}</div>
        </div>
        <p className="text-[12px] text-ink-4">Your data stays in your own Supabase project, protected by row-level security.</p>
      </div>
      <aside aria-hidden className="relative hidden overflow-hidden border-l border-line bg-surface-1 lg:block">
        <AuthDial />
      </aside>
    </div>
  );
}

/** A large, quiet instrument dial: the LifeOS mark at the scale of a watch face. */
function AuthDial() {
  const ticks = Array.from({ length: 60 }, (_, i) => i);
  return (
    <div className="absolute inset-0 grid place-items-center">
      <svg viewBox="0 0 400 400" className="h-[78%] max-h-[640px] w-auto">
        <circle cx="200" cy="200" r="182" fill="none" stroke="var(--color-line)" strokeWidth="1" />
        <circle cx="200" cy="200" r="150" fill="none" stroke="var(--color-line)" strokeWidth="1" />
        {ticks.map((i) => {
          const a = (i / 60) * Math.PI * 2;
          const long = i % 5 === 0;
          const r1 = long ? 160 : 168;
          return (
            <line
              key={i}
              x1={200 + Math.sin(a) * r1}
              y1={200 - Math.cos(a) * r1}
              x2={200 + Math.sin(a) * 176}
              y2={200 - Math.cos(a) * 176}
              stroke={long ? "var(--color-ink-4)" : "var(--color-line-strong)"}
              strokeWidth={long ? 2 : 1}
            />
          );
        })}
        <path d="M200 200 L200 78" stroke="var(--color-brass)" strokeWidth="5" strokeLinecap="round" />
        <path d="M200 200 L284 248" stroke="var(--color-lume)" strokeWidth="3" strokeLinecap="round" />
        <circle cx="200" cy="200" r="9" fill="var(--color-canvas)" stroke="var(--color-brass)" strokeWidth="3" />
      </svg>
    </div>
  );
}
