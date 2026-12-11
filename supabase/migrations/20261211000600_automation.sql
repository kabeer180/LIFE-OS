-- =============================================================================
-- LifeOS · 0006 · Automation & integrations
-- Workflows (trigger → conditions → actions), their run history, and connected
-- applications. OAuth tokens live in a table only the server (service role)
-- can read.
-- =============================================================================

create table public.workflows (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  description text check (char_length(description) <= 1000),
  -- Built-in template this workflow was created from (e.g. 'morning_briefing').
  template text check (char_length(template) <= 64),
  trigger_type text not null check (trigger_type in ('schedule', 'event', 'manual')),
  -- schedule: { "cron": "0 7 * * *", "timezone": "Asia/Kolkata" } · event: { "event": "task.overdue" }
  trigger_config jsonb not null default '{}'::jsonb check (jsonb_typeof(trigger_config) = 'object'),
  conditions jsonb not null default '[]'::jsonb check (jsonb_typeof(conditions) = 'array'),
  -- [{ "type": "create_notification", "params": { ... } }, ...]
  actions jsonb not null default '[]'::jsonb check (jsonb_typeof(actions) = 'array'),
  is_enabled boolean not null default true,
  -- When true, each run queues its actions in ai_actions for approval instead of executing.
  requires_approval boolean not null default false,
  last_run_at timestamptz,
  next_run_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);

create index workflows_due_idx on public.workflows (next_run_at) where is_enabled;
select private.track_updated_at('public.workflows');
select private.enable_owner_rls('public.workflows');

create table public.workflow_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  workflow_id uuid not null,
  status text not null default 'queued'
    check (status in ('queued', 'running', 'succeeded', 'failed', 'skipped', 'awaiting_approval')),
  trigger_source text not null default 'schedule' check (trigger_source in ('schedule', 'event', 'manual')),
  started_at timestamptz,
  finished_at timestamptz,
  output jsonb,
  error text check (char_length(error) <= 4000),
  attempt smallint not null default 1 check (attempt >= 1),
  created_at timestamptz not null default now(),
  foreign key (workflow_id, user_id) references public.workflows (id, user_id) on delete cascade
);

create index workflow_runs_workflow_idx on public.workflow_runs (workflow_id, created_at desc);
select private.enable_owner_rls('public.workflow_runs');

-- Connected applications, visible to the user (no secrets here).
create table public.integrations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  provider text not null
    check (provider in ('google_calendar', 'gmail', 'github', 'leetcode', 'codeforces', 'notion', 'n8n')),
  status text not null default 'connected' check (status in ('connected', 'error', 'revoked')),
  account_label text check (char_length(account_label) <= 200),
  scopes text[] not null default '{}',
  settings jsonb not null default '{}'::jsonb check (jsonb_typeof(settings) = 'object'),
  last_synced_at timestamptz,
  last_error text check (char_length(last_error) <= 2000),
  connected_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  unique (user_id, provider)
);

select private.track_updated_at('public.integrations');
select private.enable_owner_rls('public.integrations');

-- OAuth tokens and API secrets for integrations. RLS is enabled with NO policies,
-- and privileges are revoked from anon and authenticated: only the service role
-- (server-side code) can read or write this table.
create table public.integration_credentials (
  integration_id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  access_token text,
  refresh_token text,
  expires_at timestamptz,
  token_type text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (integration_id, user_id) references public.integrations (id, user_id) on delete cascade
);

alter table public.integration_credentials enable row level security;
revoke all on table public.integration_credentials from anon, authenticated;
grant all on table public.integration_credentials to service_role;
select private.track_updated_at('public.integration_credentials');
