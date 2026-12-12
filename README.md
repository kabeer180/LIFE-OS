# LifeOS

A personal operating system for one person: tasks, calendar, notes and focus in one place, with an AI assistant (Jarvis), goals, career, fitness, finance, analytics and automations arriving in later phases.

LifeOS is built to be honest about its data. Nothing on screen is invented: the focus recommendation and daily brief are computed from your own tasks and events, planned modules say they are planned, and AI features stay switched off until you add a key.

## Status

**Phase 1 (foundation) is complete and tested.** See [docs/ROADMAP.md](docs/ROADMAP.md) for every phase.

What works today:

- Email and password accounts, with onboarding for time zone, waking hours and currency
- **Home**: greeting and live clock, a day timeline of events, deadlines and tracked focus, a ranked "what to focus on now" with reasons, today's progress, a computed daily brief, today's priorities, the next 7 days and recent notes
- **Quick capture** from anywhere: press `C` for a task, event or note
- **Command palette**: `⌘K` / `Ctrl+K` to jump to any module or create something
- **Focus sessions**: start a timer on a task, stop it from the top bar; time is recorded
- **Tasks**: grouped into overdue, today, upcoming, no date and completed this week; complete and delete
- **Calendar**: two-week agenda in your time zone; add and delete events, all-day or timed
- **Second brain**: notes, ideas and links with tags and full-text search
- **Settings**: profile, account, AI key status (never the keys themselves), JSON export of all your data, and the activity log
- Every delete asks for confirmation, and every change is written to an append-only activity log
- Row-level security on every table: each person can only read and change their own rows

Planned modules (Jarvis, projects, goals and habits, career and learning, fitness, finance, analytics, automations) appear in the sidebar with their phase and open a page that explains what is coming. Their database tables already exist.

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

- **Unit tests** (`npm test`): time zone maths and DST, the focus engine's scoring, the daily brief, validation schemas and activity labels.
- **Database tests** (`npm run db:test`, 29 pgTAP assertions): RLS is on for every table, anonymous users read nothing, one user cannot read, change, delete or reference another user's rows, credentials are unreadable to users, the activity log is append-only, and search and triggers behave.
- **Browser walkthrough** (`e2e/phase1-walkthrough.mjs`, 49 checks): sign up, onboarding, capture with validation, home widgets, focus sessions, completing and deleting with confirmation, calendar, search, command palette, settings, export, mobile layout, sign out, and a second account that sees none of the first account's data. Run it against a production build:

```bash
EMAIL_SIGNUP_ENABLED=true npm run build && npm start
```

```bash
npm i -D playwright && npx playwright install chromium && node e2e/phase1-walkthrough.mjs
```

The walkthrough uses the `Asia/Kolkata` time zone and creates events for today and tomorrow, so run it before 21:00 local time in that zone for every check to apply.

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
