/**
 * Environment configuration. Public values are inlined at build time; secrets
 * are read on the server only and never sent to the browser.
 */

export function getSupabaseConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) {
    throw new Error(
      "Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (see .env.example).",
    );
  }
  return { url, key };
}

export function isSupabaseConfigured() {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
}

/** Server-only: reports which AI provider settings exist, without exposing values. */
export function getAiConfigStatus() {
  return {
    anthropic: Boolean(process.env.ANTHROPIC_API_KEY),
    embeddings: Boolean(process.env.VOYAGE_API_KEY || process.env.OPENAI_API_KEY),
    model: process.env.LIFEOS_AI_MODEL || "claude-opus-5-5",
  };
}
