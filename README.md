# LifeOS

A personal operating system for one person: tasks, calendar, notes and focus in one place, with an AI assistant (Jarvis), goals, career, fitness, finance, analytics and automations arriving in later phases.

LifeOS is built to be honest about its data. Nothing on screen is invented: the focus recommendation and daily brief are computed from your own tasks and events, planned modules say they are planned, and AI features stay switched off until you add a key.

## Status

**Phases 1 (foundation) and 2 (planning) are complete and tested.** See [docs/ROADMAP.md](docs/ROADMAP.md) for every phase.

What works today:

- Email and password accounts, with onboarding for time zone, waking hours and currency; forgot and reset password, change password and change email
- **Home**: greeting and live clock, a day timeline, today's plan, a ranked "what to focus on now" with reasons (top tasks from your plan count extra), today's progress, habits to check off, goal and project progress, a computed daily brief and the next 7 days
- **Plan and review**: plan the day (top three tasks, an intention, time blocks on the calendar), shut it down in the evening (wins, reflection, energy, where each unfinished task goes) and review the week with its numbers
- **Quick capture** from anywhere: press `C`. Smart capture reads `Submit report tomorrow 7pm p1 #college +Thesis ~45m every mon` into a due date, priority, tag, project, estimate and repeat rule, and shows what it understood before saving
- **Tasks**: list grouped by date or a Kanban board, filters, full editing, subtasks, checklists, repeat rules that create the next occurrence on completion, reminders, snooze and per-task history
- **Projects**: status, area, target date, milestones, a task board, progress against an even pace and a health badge
- **Goals**: category and horizon, a "why", progress from milestones, tasks, a metric or by hand, check-ins, weekly actions, sub-goals and a warning when a goal stalls
- **Habits**: daily or weekly targets on chosen weekdays, rest days that keep the streak, current and best streak, a 30-day rate, a 6-month heatmap and corrections for past days
- **Calendar**: month, week and agenda views, recurring events (delete one date or the series), deadlines and focus blocks shown with your events
- **Notifications**: an inbox in the top bar for task and habit reminders and morning and evening nudges, delivered by a database job every minute; optional browser notifications while LifeOS is open
- **Search and shortcuts**: `⌘K` / `Ctrl+K` searches tasks, events, notes, projects, goals and habits; `?` lists the keyboard shortcuts (`G` then a letter to jump)
- **Focus sessions**: start a timer on a task, stop it from the top bar; time is recorded
- **Second brain**: notes, ideas and links with tags and full-text search
- **Settings**: profile and week start, notifications, account, password and email, AI key status (never the keys themselves), JSON export of all your data, and the activity log
- Every delete asks for confirmation, and every change is written to an append-only activity log
- Row-level security on every table: each person can only read and change their own rows

Everything above runs on free tiers. Reminders are delivered inside the app rather than by a paid email or push service; password and email changes use Supabase's built-in auth emails.

Planned modules (Jarvis, career and learning, fitness, finance, analytics, automations) appear in the sidebar with their phase and open a page that explains what is coming. Their database tables already exist.

## Stack

Next.js 16 (App Router, Cache Components) · React 19 · TypeScript · Tailwind CSS 4 · Radix primitives · Supabase (Postgres, Auth, pgvector) · Zod · Vitest · pgTAP

The design system, "Chronograph", is described in [docs/DESIGN_SYSTEM.md](docs/DESIGN_SYSTEM.md). Architecture decisions are in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and the schema in [docs/DATABASE.md](docs/DATABASE.md).

## Run it locally

Requirements: Node.js 20.9 or later, and either Docker (for a local Supabase) or a hosted Supabase project.

```bash
npm install
```

### Option A: local Supabase (Docker)

```bash
npx supabase start
```

`supabase start` applies the migrations in `supabase/migrations` and prints an API URL and a publishable key. Copy the env template and fill in those two values:

```bash
cp .env.example .env.local
```

### Option B: hosted Supabase

1. Create a project at supabase.com.
2. Link it and push the schema:

```bash
npx supabase link --project-ref <your-project-ref>
```

```bash
npx supabase db push
```

3. In the dashboard, open Authentication > URL Configuration. Set the Site URL to your app's URL and add `<your-app-url>/auth/callback` to the redirect URLs.
4. Copy `.env.example` to `.env.local` and set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` from Project Settings > API.

If email confirmation is on (the hosted default), new accounts get a confirmation email before they can sign in.

### Start the app

```bash
npm run dev
```

Open http://localhost:3000 and create an account. Without Supabase settings the app shows a setup screen instead of failing.

### Environment variables

| Variable | Where it is used | Required |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Browser and server | Yes |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Browser and server. Safe to expose: RLS protects every table | Yes |
| `NEXT_PUBLIC_SITE_URL` | Fallback origin for auth email links | Production |
| `ANTHROPIC_API_KEY` | Server only. Jarvis, phase 3 | No |
| `LIFEOS_AI_MODEL` | Server only. Defaults to `claude-opus-5-5` | No |
| `VOYAGE_API_KEY` or `OPENAI_API_KEY` | Server only. Embeddings for semantic search, phase 3–4 | No |

Secrets are only read on the server and are never prefixed with `NEXT_PUBLIC_`. Settings shows whether each key is set, never its value.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build and server |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript, no emit |
| `npm test` | Unit tests (Vitest) |
| `npm run db:start` | Local Supabase stack |
| `npm run db:reset` | Recreate the local database from migrations |
| `npm run db:test` | Database tests (pgTAP): RLS, isolation, triggers, search |
| `npm run db:types` | Regenerate `src/lib/supabase/database.types.ts` |

## Testing

Three layers, all run before this version was committed:

- **Unit tests** (`npm test`, 104 tests): time zone maths and DST, the focus engine, the daily brief, smart-capture parsing, safe redirects and Google sign-in helpers, repeat rules, habit streaks, goal progress, calendar expansion, planning, validation schemas and activity labels.
- **Database tests** (`npm run db:test`, 61 pgTAP assertions): RLS is on for every table, anonymous users read nothing, one user cannot read, change, delete or reference another user's rows (including plans, reviews and check-ins), credentials are unreadable to users, the activity log is append-only, recurring tasks roll forward, and reminders and nudges are delivered once.
- **Browser walkthroughs**, run against a production build backed by a local Supabase with email auto-confirm on. They sign up throwaway accounts, so never point them at the live project.
  - `e2e/phase1-walkthrough.mjs` (49 checks): sign up, onboarding, capture with validation, home widgets, focus sessions, completing and deleting with confirmation, calendar, search, command palette, settings, export, mobile layout, sign out, and a second account that sees none of the first account's data.
  - `e2e/phase2-walkthrough.mjs` (53 checks): smart capture, task editing, repeat and board, projects and milestones, goals and check-ins, habits, the daily plan and time blocking, recurring events in month and week views, shutdown, weekly review, search, shortcuts, notifications, settings, password change and reset, open-redirect safety, cross-account isolation and mobile layout.

```bash
npm run build && npm start
```

```bash
npm i -D playwright && npx playwright install chromium
```

```bash
E2E_BASE_URL=http://localhost:3000 node e2e/phase1-walkthrough.mjs
```

```bash
E2E_BASE_URL=http://localhost:3000 E2E_DB_URL=postgres://postgres:postgres@127.0.0.1:54322/postgres E2E_SUPABASE_URL=http://127.0.0.1:54321 E2E_SERVICE_ROLE_KEY=<local service role key> node e2e/phase2-walkthrough.mjs
```

The three `E2E_*` extras are optional: with them the Phase 2 walkthrough also inserts a notification with `psql` and tests the reset-password link. Use only the local stack's keys.

The walkthroughs use the `Asia/Kolkata` time zone and create events for today and tomorrow, so run them before 21:00 local time in that zone for every check to apply.

## Project layout

```
src/
  app/                 Routes. (app) is the signed-in shell, (auth) the sign-in pages
  components/          UI primitives (ui), shell, home widgets, capture, settings
  lib/                 Supabase clients, time zones, focus engine, brief, validation
  server/              Server Actions, queries and the activity logger
  proxy.ts             Session refresh and sign-in redirects
supabase/
  migrations/          Schema, RLS policies, triggers and functions
  tests/database/      pgTAP tests
e2e/                   Browser walkthrough
docs/                  Architecture, database, design system, roadmap
```

## Privacy and safety

- Data lives in your own Supabase project. Row-level security limits every query to the signed-in user.
- Integration credentials (phase 5) live in a table no user role can read; only server code with the service role can.
- LifeOS never connects to bank accounts or moves money. Finance is manual entry only.
- Jarvis (phase 3) will ask for approval before sensitive actions and record every action it takes. It will not present itself as a medical professional.
