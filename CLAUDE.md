@AGENTS.md

# LifeOS

A personal operating system for one person: tasks, calendar, notes, focus sessions and, in later phases, the Jarvis assistant, goals, career, fitness, finance, analytics and automations. Phase 1 is shipped; the plan for every phase is in `docs/ROADMAP.md`.

## Where it runs

| What | Where |
| --- | --- |
| Live app | https://lifeos-smoky-eight.vercel.app |
| Code | github.com/kabeer180/LIFE-OS, branch `main` |
| Database and auth | Supabase project "LifeOS", ref `dtjwyjggtjgjwcgmjoob`, region ap-south-1 |
| Hosting | Vercel project `lifeos`, functions in `bom1` (Mumbai, next to the database) |

Production deploys come from `main` (check that Vercel → Settings → Environments → Production tracks `main`). `NEXT_PUBLIC_*` variables are inlined at build time, so changing one needs a redeploy.

## Rules from the owner (non-negotiable)

- Functionality before looks. Every visible button does what it says.
- Never invent data or present placeholder data as the user's own. Mark manual entries apart from automatically collected ones.
- Never hardcode AI responses. AI features stay off and say so until a key is configured.
- Secrets stay server-side, never in the repo or in `NEXT_PUBLIC_*` variables. `.env.local` is gitignored.
- Every table has row-level security; users reach only their own rows.
- Sensitive or destructive actions need explicit approval. Never silently delete user data. Log changes to `activity_log`.
- No bank connections or money movement without explicit authorization. Jarvis never presents itself as a medical professional.
- Handle errors and loading, give every module an empty state, keep it responsive.
- Never claim a feature works until it has been tested.

## Commands

```bash
npm run dev         # local app on :3000
npm run typecheck
npm run lint
npm test            # Vitest unit tests
npm run build
npm run db:start    # local Supabase (needs Docker), applies supabase/migrations
npm run db:test     # pgTAP security tests in supabase/tests/database
```

`E2E_BASE_URL=http://localhost:3000 node e2e/phase1-walkthrough.mjs` runs the 49-check browser walkthrough. It signs up its own throwaway account, so run it only against a local database with email auto-confirm on (the `supabase start` default) and `EMAIL_SIGNUP_ENABLED=true`, never against the live project. In production, email sign-up is off (no email service is configured) and new users join with Google.

## Conventions that bite

- Next.js 16 with Cache Components: middleware lives in `src/proxy.ts`. Reads of cookies, params or search params go inside `<Suspense>`. Call `io()` before reading the clock during render.
- Compare timestamps as numbers (`Date.parse`), never as ISO strings: Postgres returns `+00:00` where JavaScript writes `Z`.
- Forms use `keepValuesOnSubmit` (`src/lib/hooks`) so a validation error does not wipe what was typed.
- Supabase calls time out after 10 seconds (`src/lib/supabase/fetch.ts`) and surface the error screen instead of hanging.
- Migrations: hosted Supabase grants every privilege on new tables to `anon` and `authenticated`, so `private.enable_owner_rls` revokes everything first, then grants only what the table needs. Run `npm run db:test` after any schema change; apply a new migration to the hosted project only after it passes locally.
- Design system "Chronograph" is in `docs/DESIGN_SYSTEM.md`; architecture in `docs/ARCHITECTURE.md`; schema in `docs/DATABASE.md`.
