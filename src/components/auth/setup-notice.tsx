import { isSupabaseConfigured } from "@/lib/env";

/** Shown instead of a confusing error when the app has no Supabase configuration. */
export function SetupNotice() {
  if (isSupabaseConfigured()) return null;
  return (
    <div role="alert" className="space-y-2 rounded-[var(--radius-panel)] border border-brass/40 bg-brass/5 p-4 text-sm">
      <p className="font-medium text-brass">Supabase isn’t configured yet</p>
      <p className="text-ink-2">
        Copy <code className="text-ink-1">.env.example</code> to <code className="text-ink-1">.env.local</code>, add your Supabase URL
        and publishable key, then restart the dev server. The README has step-by-step setup.
      </p>
    </div>
  );
}
