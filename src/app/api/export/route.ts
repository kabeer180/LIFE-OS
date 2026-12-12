import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { logActivity } from "@/server/activity";

/**
 * Downloads everything the signed-in user owns as JSON. Every query runs with
 * the user's own session, so row-level security limits it to their rows.
 * Integration credentials are never readable by users and are not exported.
 */
const EXPORT_TABLES = [
  "profiles",
  "goals",
  "projects",
  "milestones",
  "tasks",
  "checklist_items",
  "habits",
  "habit_logs",
  "goal_checkins",
  "daily_plans",
  "weekly_reviews",
  "calendar_events",
  "time_entries",
  "reminders",
  "collections",
  "notes",
  "note_links",
  "conversations",
  "messages",
  "ai_memories",
  "ai_actions",
  "subjects",
  "assessments",
  "learning_sessions",
  "coding_problems",
  "contest_results",
  "resumes",
  "job_applications",
  "workouts",
  "workout_sets",
  "body_metrics",
  "daily_health",
  "subscriptions",
  "transactions",
  "budgets",
  "savings_goals",
  "workflows",
  "workflow_runs",
  "integrations",
  "notifications",
  "activity_log",
] as const;

const PAGE = 1000;

export async function GET() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const userId = auth?.claims?.sub;
  if (!userId) return NextResponse.json({ error: "Sign in to export your data." }, { status: 401 });

  const tables: Record<string, unknown[]> = {};
  for (const table of EXPORT_TABLES) {
    const rows: unknown[] = [];
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await supabase
        .from(table)
        .select("*")
        .range(from, from + PAGE - 1);
      if (error) {
        return NextResponse.json({ error: `Export failed while reading ${table}: ${error.message}` }, { status: 500 });
      }
      rows.push(...data);
      if (data.length < PAGE) break;
    }
    tables[table] = rows;
  }

  await logActivity(supabase, {
    action: "data.exported",
    entity_type: "account",
    summary: "Exported all LifeOS data as JSON",
  });

  const exportedAt = new Date().toISOString();
  const body = JSON.stringify({ format: "lifeos-export", version: 1, exported_at: exportedAt, tables }, null, 2);
  return new NextResponse(body, {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": `attachment; filename="lifeos-export-${exportedAt.slice(0, 10)}.json"`,
      "cache-control": "no-store",
    },
  });
}
