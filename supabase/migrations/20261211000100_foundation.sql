-- =============================================================================
-- LifeOS · 0001 · Foundation
-- Extensions, internal helpers, profiles, audit log and notifications.
--
-- Conventions used by every LifeOS table:
--   * `user_id uuid not null default auth.uid()` owns the row.
--   * Row Level Security is enabled with four owner-only policies
--     (see private.enable_owner_rls). The anon role gets no privileges.
--   * Parent tables expose `unique (id, user_id)` so children can use composite
--     foreign keys `(parent_id, user_id)`. This makes it impossible, at the
--     database level, to attach a row to another user's parent row.
--   * Enumerations are `text` + CHECK constraints (cheap to evolve).
--   * `created_at` / `updated_at` are maintained by triggers.
-- =============================================================================

create extension if not exists vector with schema extensions;
create extension if not exists pg_trgm with schema extensions;

-- Internal schema: never exposed through the Data API.
create schema if not exists private;
revoke all on schema private from public;

-- -----------------------------------------------------------------------------
-- Helpers
-- -----------------------------------------------------------------------------

create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Adds the `updated_at` trigger to a table.
create or replace function private.track_updated_at(target regclass)
returns void
language plpgsql
set search_path = ''
as $$
begin
  execute format(
    'create trigger set_updated_at before update on %s for each row execute function private.set_updated_at()',
    target
  );
end;
$$;

-- Enables RLS with owner-only policies, grants table access to signed-in users
-- (rows are still filtered by the policies) and removes anon access.
-- Privileges are reset first: hosted Supabase grants every privilege on new
-- public tables by default, including TRUNCATE, which RLS does not cover.
create or replace function private.enable_owner_rls(target regclass)
returns void
language plpgsql
set search_path = ''
as $$
begin
  execute format('alter table %s enable row level security', target);
  execute format('revoke all on table %s from anon, authenticated', target);
  execute format('grant select, insert, update, delete on table %s to authenticated', target);
  execute format('grant all on table %s to service_role', target);
  execute format(
    'create policy "Owners can read their rows" on %s for select to authenticated using ((select auth.uid()) = user_id)',
    target
  );
  execute format(
    'create policy "Owners can insert their rows" on %s for insert to authenticated with check ((select auth.uid()) = user_id)',
    target
  );
  execute format(
    'create policy "Owners can update their rows" on %s for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)',
    target
  );
  execute format(
    'create policy "Owners can delete their rows" on %s for delete to authenticated using ((select auth.uid()) = user_id)',
    target
  );
end;
$$;

-- -----------------------------------------------------------------------------
-- Profiles (1:1 with auth.users)
-- -----------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (char_length(display_name) between 1 and 80),
  avatar_url text,
  timezone text not null default 'UTC' check (char_length(timezone) between 1 and 64),
  currency text not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  week_starts_on smallint not null default 1 check (week_starts_on between 0 and 6),
  day_starts_at time not null default '07:00',
  day_ends_at time not null default '23:00',
  -- Feature and assistant preferences (model, proactive suggestions, theme...).
  preferences jsonb not null default '{}'::jsonb check (jsonb_typeof(preferences) = 'object'),
  onboarded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.profiles is 'Per-user settings. Created automatically when an auth user signs up.';

select private.track_updated_at('public.profiles');

alter table public.profiles enable row level security;
revoke all on table public.profiles from anon, authenticated;
grant select, update on table public.profiles to authenticated;
grant all on table public.profiles to service_role;

create policy "Users can read their profile" on public.profiles
  for select to authenticated using ((select auth.uid()) = id);
create policy "Users can update their profile" on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- Create a profile for every new auth user.
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name, timezone)
  values (
    new.id,
    nullif(left(trim(new.raw_user_meta_data ->> 'display_name'), 80), ''),
    coalesce(nullif(new.raw_user_meta_data ->> 'timezone', ''), 'UTC')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- -----------------------------------------------------------------------------
-- Activity log (append-only audit trail of user, assistant and automation actions)
-- -----------------------------------------------------------------------------

create table public.activity_log (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  actor text not null default 'user' check (actor in ('user', 'assistant', 'automation', 'system')),
  action text not null check (char_length(action) between 1 and 64),
  entity_type text check (char_length(entity_type) <= 64),
  entity_id uuid,
  summary text check (char_length(summary) <= 500),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

comment on table public.activity_log is 'Append-only record of what changed and who (user, assistant, automation) changed it.';

create index activity_log_user_created_idx on public.activity_log (user_id, created_at desc);
create index activity_log_entity_idx on public.activity_log (entity_type, entity_id);

alter table public.activity_log enable row level security;
revoke all on table public.activity_log from anon, authenticated;
grant select, insert on table public.activity_log to authenticated;
grant usage on sequence public.activity_log_id_seq to authenticated;
grant all on table public.activity_log to service_role;
-- Append-only: no update policy, no delete policy.
create policy "Owners can read their activity" on public.activity_log
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Owners can append activity" on public.activity_log
  for insert to authenticated with check ((select auth.uid()) = user_id);

-- -----------------------------------------------------------------------------
-- Notifications (in-app inbox; delivery channels arrive with automations)
-- -----------------------------------------------------------------------------

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null default 'info' check (kind in ('info', 'reminder', 'deadline', 'insight', 'approval', 'automation', 'system')),
  title text not null check (char_length(title) between 1 and 200),
  body text check (char_length(body) <= 2000),
  link text check (char_length(link) <= 500),
  entity_type text,
  entity_id uuid,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index notifications_user_unread_idx on public.notifications (user_id, created_at desc) where read_at is null;

select private.enable_owner_rls('public.notifications');
