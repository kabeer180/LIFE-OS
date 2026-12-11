# Database

Postgres on Supabase. The schema for every phase is in place from the start so modules can link to each other (a task to a goal, a study session to a subject) without later rewrites. Migrations live in `supabase/migrations` and are applied in order.

## Conventions

- Every user-owned table has `user_id uuid not null default auth.uid()` referencing `auth.users` with `on delete cascade`, plus `created_at` and, where rows change, `updated_at` maintained by a trigger.
- **RLS everywhere.** `private.enable_owner_rls(table)` enables RLS, revokes access from `anon`, and creates four policies (select, insert, update, delete) that all check `user_id = (select auth.uid())`. The subquery form lets Postgres evaluate `auth.uid()` once per statement.
- **Cross-user references are impossible.** Parent tables have `unique (id, user_id)` and children reference `(parent_id, user_id)`. A user cannot attach a task to someone else's project even by guessing its id. Optional links use `on delete set null (parent_id)` so deleting a project keeps its tasks.
- **Helpers live in the `private` schema**, which the API does not expose.
- **Check constraints** guard enums, ranges (priority 1–4, progress 0–100) and ordering (an event ends after it starts).
- `source` columns say where a row came from: `manual`, `assistant`, `automation`, `timer`, `import` or an integration. Analytics will use this to separate manually entered data from automatically collected data.

## Migrations

| File | Tables |
| --- | --- |
| `…000100_foundation` | `profiles`, `activity_log`, `notifications` and the RLS helpers |
| `…000200_productivity` | `goals`, `projects`, `milestones`, `tasks`, `checklist_items`, `habits`, `habit_logs`, `calendar_events`, `time_entries`, `reminders` |
| `…000300_knowledge` | `collections`, `notes`, `note_links`, `knowledge_chunks`, `match_knowledge_chunks()` |
| `…000400_assistant` | `conversations`, `messages`, `ai_memories`, `ai_actions` |
| `…000500_life` | `subjects`, `assessments`, `learning_sessions`, `coding_problems`, `contest_results`, `resumes`, `job_applications`, `workouts`, `workout_sets`, `body_metrics`, `daily_health`, `subscriptions`, `transactions`, `budgets`, `savings_goals` |
| `…000600_automation` | `workflows`, `workflow_runs`, `integrations`, `integration_credentials` |

40 tables, all with RLS.

## Notable tables

**`profiles`**: one row per account, created by the `on_auth_user_created` trigger from sign-up metadata. Holds display name, IANA time zone, currency, week start, waking hours and `onboarded_at`.

**`activity_log`**: append-only. Users can insert and read their own rows; there are no update or delete grants or policies, so history cannot be rewritten. `actor` is `user`, `assistant`, `automation` or `system`.

**`tasks`**: status (`todo`, `in_progress`, `done`, `cancelled`), priority 1–4, due date and optional time, scheduled date, estimate and actual minutes, recurrence rule (RFC 5545), tags, and optional links to a project, goal, milestone, parent task (subtasks) and the recurring task it was generated from. A trigger sets `completed_at` when a task is marked done and clears it when reopened.

**`calendar_events`**: timestamps with time zone, `all_day`, category (class, exam, meeting, focus, personal, deadline, workout, other), recurrence rule, and `source` + `external_id` (unique per source) for calendar sync.

**`time_entries`**: focus and activity sessions. `ended_at` is null while running, a partial unique index allows one running entry per user, and `duration_minutes` is a generated column.

**`notes`**: kind (note, idea, link, video, research, document, image, snippet), content, URL, file fields for phase 4, extracted text, summary, tags, pin and archive. `search` is a generated, weighted `tsvector` over title (A), summary and tags (B), and content plus extracted text (C), with a GIN index. A trigram index on the title supports fuzzy matching.

**`knowledge_chunks`**: text chunks with `vector(1024)` embeddings and an HNSW cosine index. `match_knowledge_chunks(query_embedding, match_count, min_similarity)` runs as the caller, so RLS filters results to the caller's own notes.

**`ai_actions`**: Jarvis's approval queue and execution log: tool name, validated arguments, risk (`read`, `write`, `sensitive`), status (`proposed`, `approved`, `rejected`, `executed`, `failed`, `expired`), result or error, and timestamps.

**`integration_credentials`**: RLS enabled with no policies and no grants for `anon` or `authenticated`. Only the service role, used in server code, can read or write it.

**`transactions`** and the rest of finance: manual entry only. There are no bank connections.

## Search

- Full text: `notes.search @@ websearch_to_tsquery('english', q)` via `textSearch('search', q, { type: 'websearch', config: 'english' })`.
- Semantic (phase 3): embed the query, call `match_knowledge_chunks`.

## Data export

`GET /api/export` returns every table above except `integration_credentials` (secrets) and `knowledge_chunks` (embeddings, which are derived from notes and rebuilt on import). Queries run as the user, so the export contains only their rows.

## Tests

`supabase/tests/database/001_security.test.sql` (pgTAP, 29 assertions) checks:

- RLS is enabled on every public table, and `anon` can read nothing
- users cannot read `integration_credentials`
- sign-up creates a profile; `user_id` defaults to the caller
- the completion trigger sets and clears `completed_at`
- full-text search matches content and tags
- the activity log rejects updates and deletes
- only one timer can run at a time, and duration is computed
- vector search returns only the caller's chunks
- a second user cannot read, update or delete the first user's rows, cannot insert rows owned by someone else, and cannot link to someone else's project

Run them with `npm run db:test` (requires `supabase start`).

## Changing the schema

1. Add a new file in `supabase/migrations` named `<timestamp>_<name>.sql`. Never edit an applied migration.
2. For a new user-owned table, include `user_id … default auth.uid()`, then `select private.enable_owner_rls('public.<table>')` and, if it has `updated_at`, `select private.track_updated_at('public.<table>')`.
3. `npm run db:reset`, then `npm run db:types` to refresh the TypeScript types.
4. Add pgTAP checks for any new policy or trigger.
