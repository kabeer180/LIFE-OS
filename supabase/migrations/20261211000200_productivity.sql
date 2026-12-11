-- =============================================================================
-- LifeOS · 0002 · Productivity
-- Goals, projects, milestones, tasks, checklists, habits, calendar, time tracking
-- and reminders.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Goals
-- -----------------------------------------------------------------------------

create table public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  parent_goal_id uuid,
  title text not null check (char_length(title) between 1 and 200),
  description text check (char_length(description) <= 5000),
  why text check (char_length(why) <= 2000),
  category text not null default 'personal'
    check (category in ('education', 'career', 'programming', 'fitness', 'finance', 'personal', 'projects', 'other')),
  horizon text not null default 'medium' check (horizon in ('short', 'medium', 'long')),
  status text not null default 'active' check (status in ('active', 'paused', 'completed', 'abandoned')),
  -- How progress is measured: by milestones, by a numeric metric, or set manually.
  progress_mode text not null default 'milestones' check (progress_mode in ('milestones', 'metric', 'manual')),
  metric_unit text check (char_length(metric_unit) <= 32),
  metric_start numeric,
  metric_target numeric,
  metric_current numeric,
  manual_progress smallint check (manual_progress between 0 and 100),
  start_date date,
  target_date date,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  check (target_date is null or start_date is null or target_date >= start_date),
  foreign key (parent_goal_id, user_id) references public.goals (id, user_id) on delete set null (parent_goal_id),
  check (parent_goal_id is null or parent_goal_id <> id)
);

create index goals_user_status_idx on public.goals (user_id, status, target_date);
select private.track_updated_at('public.goals');
select private.enable_owner_rls('public.goals');

-- -----------------------------------------------------------------------------
-- Projects
-- -----------------------------------------------------------------------------

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  goal_id uuid,
  name text not null check (char_length(name) between 1 and 200),
  description text check (char_length(description) <= 5000),
  status text not null default 'active' check (status in ('planning', 'active', 'paused', 'completed', 'archived')),
  area text not null default 'personal'
    check (area in ('education', 'career', 'programming', 'fitness', 'finance', 'personal', 'projects', 'other')),
  color text check (color ~ '^#[0-9a-fA-F]{6}$'),
  repo_url text check (char_length(repo_url) <= 500),
  live_url text check (char_length(live_url) <= 500),
  start_date date,
  target_date date,
  completed_at timestamptz,
  position double precision not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  check (target_date is null or start_date is null or target_date >= start_date),
  foreign key (goal_id, user_id) references public.goals (id, user_id) on delete set null (goal_id)
);

create index projects_user_status_idx on public.projects (user_id, status);
create index projects_goal_idx on public.projects (goal_id);
select private.track_updated_at('public.projects');
select private.enable_owner_rls('public.projects');

-- -----------------------------------------------------------------------------
-- Milestones (belong to a goal, a project, or both)
-- -----------------------------------------------------------------------------

create table public.milestones (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  goal_id uuid,
  project_id uuid,
  title text not null check (char_length(title) between 1 and 200),
  description text check (char_length(description) <= 2000),
  due_date date,
  completed_at timestamptz,
  position double precision not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  check (goal_id is not null or project_id is not null),
  foreign key (goal_id, user_id) references public.goals (id, user_id) on delete cascade,
  foreign key (project_id, user_id) references public.projects (id, user_id) on delete cascade
);

create index milestones_goal_idx on public.milestones (goal_id, position);
create index milestones_project_idx on public.milestones (project_id, position);
select private.track_updated_at('public.milestones');
select private.enable_owner_rls('public.milestones');

-- -----------------------------------------------------------------------------
-- Tasks
-- -----------------------------------------------------------------------------

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  project_id uuid,
  goal_id uuid,
  milestone_id uuid,
  parent_task_id uuid,
  title text not null check (char_length(title) between 1 and 500),
  notes text check (char_length(notes) <= 20000),
  status text not null default 'todo' check (status in ('todo', 'in_progress', 'done', 'cancelled')),
  -- 1 = low, 2 = medium, 3 = high, 4 = urgent
  priority smallint not null default 2 check (priority between 1 and 4),
  -- Deadline. Dates are interpreted in the user's profile timezone.
  due_date date,
  due_time time,
  -- The day the user plans to work on it (may differ from the deadline).
  scheduled_date date,
  estimate_minutes integer check (estimate_minutes between 1 and 10080),
  actual_minutes integer check (actual_minutes between 0 and 100000),
  -- RFC 5545 RRULE subset, e.g. 'FREQ=DAILY' or 'FREQ=WEEKLY;BYDAY=MO,WE'.
  recurrence_rule text check (char_length(recurrence_rule) <= 200),
  -- For generated occurrences: the task the occurrence was created from.
  recurrence_source_id uuid,
  tags text[] not null default '{}' check (cardinality(tags) <= 20),
  position double precision not null default 0,
  source text not null default 'manual' check (source in ('manual', 'assistant', 'automation', 'import')),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  check (due_time is null or due_date is not null),
  check (parent_task_id is null or parent_task_id <> id),
  foreign key (project_id, user_id) references public.projects (id, user_id) on delete set null (project_id),
  foreign key (goal_id, user_id) references public.goals (id, user_id) on delete set null (goal_id),
  foreign key (milestone_id, user_id) references public.milestones (id, user_id) on delete set null (milestone_id),
  foreign key (parent_task_id, user_id) references public.tasks (id, user_id) on delete cascade,
  foreign key (recurrence_source_id, user_id) references public.tasks (id, user_id) on delete set null (recurrence_source_id)
);

comment on column public.tasks.priority is '1 = low, 2 = medium, 3 = high, 4 = urgent';

create index tasks_user_open_due_idx on public.tasks (user_id, due_date) where status in ('todo', 'in_progress');
create index tasks_user_scheduled_idx on public.tasks (user_id, scheduled_date) where status in ('todo', 'in_progress');
create index tasks_user_completed_idx on public.tasks (user_id, completed_at desc) where completed_at is not null;
create index tasks_project_idx on public.tasks (project_id);
create index tasks_goal_idx on public.tasks (goal_id);
create index tasks_parent_idx on public.tasks (parent_task_id);
create index tasks_tags_idx on public.tasks using gin (tags);

-- Keep completed_at consistent with status.
create or replace function private.sync_task_completion()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'done' then
    if tg_op = 'INSERT' or old.status is distinct from 'done' then
      new.completed_at := coalesce(new.completed_at, now());
    end if;
  else
    new.completed_at := null;
  end if;
  return new;
end;
$$;

create trigger sync_task_completion
  before insert or update of status, completed_at on public.tasks
  for each row execute function private.sync_task_completion();

select private.track_updated_at('public.tasks');
select private.enable_owner_rls('public.tasks');

-- -----------------------------------------------------------------------------
-- Checklist items (lightweight steps inside a task)
-- -----------------------------------------------------------------------------

create table public.checklist_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  task_id uuid not null,
  content text not null check (char_length(content) between 1 and 500),
  is_done boolean not null default false,
  position double precision not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (task_id, user_id) references public.tasks (id, user_id) on delete cascade
);

create index checklist_items_task_idx on public.checklist_items (task_id, position);
select private.track_updated_at('public.checklist_items');
select private.enable_owner_rls('public.checklist_items');

-- -----------------------------------------------------------------------------
-- Habits and habit logs
-- -----------------------------------------------------------------------------

create table public.habits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  goal_id uuid,
  name text not null check (char_length(name) between 1 and 120),
  description text check (char_length(description) <= 2000),
  cadence text not null default 'daily' check (cadence in ('daily', 'weekly')),
  -- Times per period (per day for daily habits, per week for weekly habits).
  target_count smallint not null default 1 check (target_count between 1 and 50),
  -- For daily habits: which weekdays count (0 = Sunday ... 6 = Saturday). Empty = every day.
  weekdays smallint[] not null default '{}'
    check (weekdays <@ array[0, 1, 2, 3, 4, 5, 6]::smallint[]),
  color text check (color ~ '^#[0-9a-fA-F]{6}$'),
  reminder_time time,
  position double precision not null default 0,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (goal_id, user_id) references public.goals (id, user_id) on delete set null (goal_id)
);

create index habits_user_active_idx on public.habits (user_id, position) where archived_at is null;
select private.track_updated_at('public.habits');
select private.enable_owner_rls('public.habits');

create table public.habit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  habit_id uuid not null,
  log_date date not null,
  count smallint not null default 1 check (count between 1 and 100),
  note text check (char_length(note) <= 500),
  source text not null default 'manual' check (source in ('manual', 'assistant', 'automation', 'integration')),
  created_at timestamptz not null default now(),
  unique (habit_id, log_date),
  foreign key (habit_id, user_id) references public.habits (id, user_id) on delete cascade
);

create index habit_logs_user_date_idx on public.habit_logs (user_id, log_date desc);
select private.enable_owner_rls('public.habit_logs');

-- -----------------------------------------------------------------------------
-- Calendar events
-- -----------------------------------------------------------------------------

create table public.calendar_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  task_id uuid,
  project_id uuid,
  title text not null check (char_length(title) between 1 and 300),
  description text check (char_length(description) <= 5000),
  location text check (char_length(location) <= 300),
  category text not null default 'other'
    check (category in ('class', 'exam', 'meeting', 'focus', 'personal', 'deadline', 'workout', 'other')),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  all_day boolean not null default false,
  recurrence_rule text check (char_length(recurrence_rule) <= 200),
  color text check (color ~ '^#[0-9a-fA-F]{6}$'),
  source text not null default 'manual' check (source in ('manual', 'assistant', 'automation', 'google')),
  external_id text,
  external_calendar_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at >= starts_at),
  foreign key (task_id, user_id) references public.tasks (id, user_id) on delete set null (task_id),
  foreign key (project_id, user_id) references public.projects (id, user_id) on delete set null (project_id)
);

create index calendar_events_user_range_idx on public.calendar_events (user_id, starts_at, ends_at);
create unique index calendar_events_external_idx
  on public.calendar_events (user_id, source, external_id) where external_id is not null;
select private.track_updated_at('public.calendar_events');
select private.enable_owner_rls('public.calendar_events');

-- -----------------------------------------------------------------------------
-- Time entries (focus timer and manual logs; the basis of time analytics)
-- -----------------------------------------------------------------------------

create table public.time_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  task_id uuid,
  project_id uuid,
  category text not null default 'deep_work'
    check (category in ('deep_work', 'study', 'coding', 'reading', 'exercise', 'admin', 'meeting', 'other')),
  started_at timestamptz not null,
  -- NULL while a timer is running.
  ended_at timestamptz,
  duration_minutes integer generated always as (
    case when ended_at is null then null
    else (extract(epoch from (ended_at - started_at)) / 60)::integer end
  ) stored,
  note text check (char_length(note) <= 1000),
  -- 'timer' and 'manual' are entered by the user; 'integration' is collected automatically.
  source text not null default 'manual' check (source in ('timer', 'manual', 'integration')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ended_at is null or ended_at > started_at),
  foreign key (task_id, user_id) references public.tasks (id, user_id) on delete set null (task_id),
  foreign key (project_id, user_id) references public.projects (id, user_id) on delete set null (project_id)
);

-- At most one running timer per user.
create unique index time_entries_one_running_idx on public.time_entries (user_id) where ended_at is null;
create index time_entries_user_started_idx on public.time_entries (user_id, started_at desc);
select private.track_updated_at('public.time_entries');
select private.enable_owner_rls('public.time_entries');

-- -----------------------------------------------------------------------------
-- Reminders (polymorphic; delivered by the automation engine)
-- -----------------------------------------------------------------------------

create table public.reminders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  entity_type text not null
    check (entity_type in ('task', 'event', 'habit', 'goal', 'assessment', 'subscription', 'custom')),
  entity_id uuid,
  remind_at timestamptz not null,
  channel text not null default 'in_app' check (channel in ('in_app', 'email', 'push')),
  message text check (char_length(message) <= 500),
  sent_at timestamptz,
  dismissed_at timestamptz,
  created_at timestamptz not null default now()
);

create index reminders_due_idx on public.reminders (remind_at) where sent_at is null and dismissed_at is null;
create index reminders_entity_idx on public.reminders (entity_type, entity_id);
select private.enable_owner_rls('public.reminders');
