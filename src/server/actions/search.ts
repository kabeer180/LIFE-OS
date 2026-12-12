"use server";

import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getViewer } from "@/lib/auth/session";
import { localDate } from "@/lib/calendar/expand";

export type SearchHit = {
  kind: "task" | "note" | "project" | "goal" | "habit" | "event";
  id: string;
  title: string;
  detail: string | null;
  href: string;
};

/** Escapes LIKE wildcards so the user's text is matched literally. */
function likePattern(q: string) {
  return `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}

/**
 * Searches the user's own records by title (notes use full-text search across
 * their content). Row-level security limits every query to the user's rows.
 */
export async function searchEverything(input: { q: string }): Promise<{ ok: boolean; hits: SearchHit[]; message?: string }> {
  const viewer = await getViewer();
  const parsed = z.object({ q: z.string().trim().min(2).max(100) }).safeParse(input);
  if (!parsed.success) return { ok: true, hits: [] };
  const q = parsed.data.q;
  const pattern = likePattern(q);
  const supabase = await createClient();

  const [tasks, notes, projects, goals, habits, events] = await Promise.all([
    supabase.from("tasks").select("id, title, status, due_date").ilike("title", pattern).order("updated_at", { ascending: false }).limit(8),
    supabase.from("notes").select("id, title, kind").textSearch("search", q, { type: "websearch", config: "english" }).limit(6),
    supabase.from("projects").select("id, name, status").ilike("name", pattern).limit(5),
    supabase.from("goals").select("id, title, status").ilike("title", pattern).limit(5),
    supabase.from("habits").select("id, name, archived_at").ilike("name", pattern).limit(5),
    supabase.from("calendar_events").select("id, title, starts_at").ilike("title", pattern).order("starts_at", { ascending: false }).limit(5),
  ]);
  const failed = [tasks, notes, projects, goals, habits, events].find((r) => r.error);
  if (failed?.error) return { ok: false, hits: [], message: `Search failed: ${failed.error.message}` };

  const hits: SearchHit[] = [
    ...(tasks.data ?? []).map((t) => ({
      kind: "task" as const,
      id: t.id,
      title: t.title,
      detail: t.status === "done" ? "Done" : t.due_date ? `Due ${t.due_date}` : null,
      href: `/tasks/${t.id}`,
    })),
    ...(notes.data ?? []).map((n) => ({ kind: "note" as const, id: n.id, title: n.title, detail: n.kind, href: `/brain?q=${encodeURIComponent(n.title)}` })),
    ...(projects.data ?? []).map((p) => ({ kind: "project" as const, id: p.id, title: p.name, detail: p.status, href: `/projects/${p.id}` })),
    ...(goals.data ?? []).map((g) => ({ kind: "goal" as const, id: g.id, title: g.title, detail: g.status, href: `/goals/${g.id}` })),
    ...(habits.data ?? []).map((h) => ({ kind: "habit" as const, id: h.id, title: h.name, detail: h.archived_at ? "Archived" : null, href: "/habits" })),
    ...(events.data ?? []).map((e) => ({
      kind: "event" as const,
      id: e.id,
      title: e.title,
      detail: localDate(Date.parse(e.starts_at), viewer.timeZone),
      href: `/calendar?view=day&date=${localDate(Date.parse(e.starts_at), viewer.timeZone)}`,
    })),
  ];
  return { ok: true, hits };
}
