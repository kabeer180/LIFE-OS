# Architecture

LifeOS is one Next.js application backed by one Supabase project. This document records the decisions behind that shape and how later phases fit into it.

## Principles

1. **The database is the security boundary.** Every user-owned table has row-level security (RLS). The app talks to Postgres as the signed-in user, so a bug in application code cannot read someone else's rows.
2. **Nothing invented.** Screens show stored data or values computed from it. Recommendations explain their reasons. Unbuilt modules say so.
3. **Every change is recorded.** Server Actions write to an append-only `activity_log`. Deletions always ask for confirmation first.
4. **Secrets stay on the server.** Only the Supabase URL and publishable key reach the browser. AI and integration keys are read in server code only.
5. **Small first.** One deployable, no extra services until a phase needs them.

## Overview

```
Browser ──► Next.js (Vercel or any Node host)
             ├─ proxy.ts             refreshes the session, redirects signed-out visitors
             ├─ Server Components     read data through the user's Supabase session
             ├─ Server Actions        validate with Zod, write, log activity, revalidate
             └─ Route Handlers        auth callback, sign-out, JSON export
                     │
                     ▼
             Supabase
             ├─ Auth                  email + password, Google (OAuth)
             ├─ Postgres + RLS        all application data
             ├─ pgvector, pg_trgm     semantic and fuzzy search (vectors used from phase 3)
             └─ Storage               files, from phase 4
```

## Next.js

- **Version 16 with Cache Components and Partial Prefetching.** Static shells (sidebar, headers, skeletons) are prerendered; user data streams in behind `<Suspense>`. Reading cookies or the clock happens inside those boundaries. `createClient()` calls `io()` so the Supabase auth client's clock reads never leak into prerendered output.
- **`proxy.ts`** (the Next 16 name for middleware) refreshes the Supabase session cookie and redirects signed-out visitors to `/sign-in?next=…`. It is an optimistic check only.
- **Data access layer.** `getViewer()` in `src/lib/auth/session.ts` verifies the session with `getClaims()`, loads the profile, and is memoised per request. Every page and Server Action calls it before touching data. A database failure throws to the route's error screen; a session whose profile is gone is signed out.
- **Server Actions** live in `src/server/actions`. Each one validates input with a Zod schema from `src/lib/validation/schemas.ts`, writes through the user's session, appends to the activity log and revalidates the layout. Forms submit through `keepValuesOnSubmit` so a rejected form keeps what the user typed.
- **Resilience.** Supabase requests time out after 10 seconds, so an unreachable database produces an error screen with a retry button instead of an endless spinner. `error.tsx` covers the signed-in shell and `global-error.tsx` the root.

### Why not FastAPI now

Phase 1 needs CRUD, auth and a few computed views, which Server Actions and RLS cover with less code and one deployment. A Python service becomes worth its cost for heavy document processing (PDF parsing, OCR, batch embeddings) in phase 4. If added, it runs behind the same Supabase auth: it receives the user's JWT and queries Postgres with it, so RLS still applies.

## Computed features (no AI)

- **Focus engine** (`src/lib/focus/engine.ts`): scores each open task from priority, deadline distance, due time, scheduled date, status, goal link and how well it fits the free time before the next event. It returns the pick, two alternatives and the reasons with their weights. Pure functions, unit tested.
- **Daily brief** (`src/lib/brief.ts`): turns today's counts into a few plain sentences. It is labelled as computed, not written by AI.
- **Planning** (Phase 2): smart capture (`src/lib/capture/parse.ts`) turns a typed line into fields and shows what it understood; repeat rules (`src/lib/recurrence.ts`) are a small RFC 5545 subset; habit streaks and rates (`src/lib/habits/stats.ts`), goal progress and pace (`src/lib/goals/progress.ts`), calendar expansion (`src/lib/calendar/expand.ts`) and free-slot finding for time blocks (`src/lib/planning/schedule.ts`) are all pure functions with unit tests.
- **Time zones** (`src/lib/time/zone.ts`): all day boundaries are computed in the user's IANA zone with `Intl`, including DST transitions. Timestamps are compared as instants, never as strings, because Postgres and JavaScript format ISO strings differently.

## Notifications without paid services

LifeOS uses no email, SMS or push provider. A `pg_cron` job runs `private.deliver_due_reminders()` every minute and writes due reminders and nudges into `notifications`. The top bar polls `/api/notifications` every minute while the app is open, shows new items as toasts and in the inbox, and, if the user switches it on in Settings, raises a browser notification through the Notification API. Nothing arrives while every LifeOS tab is closed; a service worker with Web Push could add that later at no cost. Password reset and email change use Supabase Auth's built-in emails, which are rate-limited on the free tier.

## Jarvis (phase 3)

- **API:** Anthropic Messages API from server code, model `claude-opus-5-5` by default (`LIFEOS_AI_MODEL` overrides), adaptive thinking, streaming responses, and server-side refusal fallbacks enabled.
- **Tool loop:** a manual tool-use loop rather than an SDK runner, because every tool call passes through LifeOS's own approval and logging step. Tools are defined with Zod schemas and validated again before execution. Each tool runs through the user's Supabase session, so it can only touch that user's rows.
- **Approvals:** tools are classed as read, write or sensitive. Reads run directly. Writes run and are logged. Sensitive actions (deleting data, sending email, anything external) are stored in `ai_actions` with status `proposed` and run only after the user approves them in the UI. Nothing is deleted silently.
- **Memory:** `ai_memories` holds facts the user has confirmed or asked Jarvis to remember, with importance and optional expiry. Users can view and delete memories.
- **RAG:** notes are chunked into `knowledge_chunks` with 1024-dimension embeddings (Voyage, or OpenAI `text-embedding-3` at 1024 dimensions). `match_knowledge_chunks()` runs with the caller's privileges, so vector search respects RLS. Answers cite the notes they used. Full-text search (`notes.search`) handles exact terms.
- **Without a key** the assistant page explains what to configure. It does not fake replies.
- **Health and safety:** Jarvis does not present itself as a medical professional and points to qualified help for medical questions.

## Automations (phase 5)

A small workflow engine inside the app rather than n8n first:

- `workflows` store a trigger (schedule, event or manual), conditions and a list of actions as JSON.
- A scheduler (Vercel Cron or Supabase `pg_cron`) calls a protected route every few minutes. It finds due workflows, runs them with the service role scoped to the workflow's owner, and records each run in `workflow_runs` with output or error.
- Workflows that touch the outside world, or that the user marks, need approval and create a notification instead of acting.
- n8n can be connected later as one more integration for people who want it.

## Integrations

`integrations` records which providers a user has connected (Google Calendar, Gmail, GitHub, LeetCode, Codeforces, Notion, n8n). Tokens go in `integration_credentials`, which has RLS enabled and no user policies: only server code using the service role can read it. Until an integration's keys are configured, its screen shows what is needed and says it is not connected.

Finance never connects to banks or initiates payments.

## Desktop (phase 6)

Tauri 2 wraps the deployed web app, adding a global capture hotkey, tray menu and native notifications. The web app stays the source of truth; offline support is out of scope until then.

## Testing

| Layer | Tool | Covers |
| --- | --- | --- |
| Unit | Vitest | Time zones, focus engine, brief, capture parsing, recurrence, habits, goals, calendar expansion, planning, validation, labels |
| Database | pgTAP | RLS on every table, cross-user isolation, append-only log, triggers, search, recurring tasks, reminder delivery |
| Browser | Playwright scripts | Full Phase 1 and Phase 2 flows, mobile layout, second-user isolation, open-redirect safety |
