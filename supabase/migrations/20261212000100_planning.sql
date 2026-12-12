-- =============================================================================
-- LifeOS · 0007 · Planning (phase 2)
-- Daily plans and shutdowns, weekly reviews, goal check-ins, habit skips,
-- recurring tasks and events, and reminder delivery.
--
-- Additive only: no existing column or row is removed or rewritten.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Goals: progress from linked tasks, and when progress last moved
-- -----------------------------------------------------------------------------

alter table public.goals drop constraint if exists goals_progress_mode_check;
alter table public.goals
  add constraint goals_progress_mode_check
  check (progress_mode in ('milestones', 'metric', 'manual', 'tasks'));

alter table public.goals
  add column progress_updated_at timestamptz not null default now();

comment on column public.goals.progress_updated_at is
  'Last time the goal moved: a linked task or milestone completed, a habit logged, a check-in or a progress edit.';

-- Check-ins record each progress update so reviews can show what moved.
create table public.goal_checkins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  goal_id uuid not null,
  -- New metric value (metric goals) or new percentage (manual goals).
  value numeric,
  progress smallint check (progress between 0 and 100),
  note text check (char_length(note) <= 1000),
  created_at timestamptz not null default now(),
  check (value is not null or progress is not null or note is not null),
  foreign key (goal_id, user_id) references public.goals (id, user_id) on delete cascade
);

create index goal_checkins_goal_idx on public.goal_checkins (goal_id, created_at desc);
create index goal_checkins_user_created_idx on public.goal_checkins (user_id, created_at desc);
select private.enable_owner_rls('public.goal_checkins');

-- -----------------------------------------------------------------------------
-- Habits: planned skips (rest days) and reminder bookkeeping
-- -----------------------------------------------------------------------------

alter table public.habit_logs
  add column kind text not null default 'done' check (kind in ('done', 'skip'));

comment on column public.habit_logs.kind is
  'done = the habit was done (count times); skip = a planned rest day that keeps the streak but does not count as done.';

alter table public.habits add column last_reminded_on date;

-- -----------------------------------------------------------------------------
-- Calendar: removed occurrences of recurring events
-- -----------------------------------------------------------------------------

alter table public.calendar_events
  add column recurrence_exceptions date[] not null default '{}'
  check (cardinality(recurrence_exceptions) <= 1000);

comment on column public.calendar_events.recurrence_exceptions is
  'Local dates of occurrences removed from a recurring event.';

-- -----------------------------------------------------------------------------
-- Tasks: lookup of the occurrence generated from a completed recurring task
-- -----------------------------------------------------------------------------

create index tasks_recurrence_source_idx on public.tasks (recurrence_source_id) where recurrence_source_id is not null;

-- -----------------------------------------------------------------------------
-- Reminders: minutes before the deadline or start, so a recurring task's
-- reminder can follow it to the next occurrence
-- -----------------------------------------------------------------------------

alter table public.reminders
  add column offset_minutes integer check (offset_minutes between 0 and 40320);

-- -----------------------------------------------------------------------------
-- Profiles: planning nudges
-- -----------------------------------------------------------------------------

alter table public.profiles
  add column nudge_plan boolean not null default true,
  add column nudge_shutdown boolean not null default true,
  add column plan_nudged_on date,
  add column shutdown_nudged_on date;

-- -----------------------------------------------------------------------------
-- Daily plans (morning plan and evening shutdown)
-- -----------------------------------------------------------------------------

create table public.daily_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  plan_date date not null,
  -- The day's top tasks, in order. Ids that no longer resolve are ignored when read.
  top_task_ids uuid[] not null default '{}' check (cardinality(top_task_ids) <= 5),
  intention text check (char_length(intention) <= 300),
  planned_at timestamptz,
  shutdown_at timestamptz,
  wins text check (char_length(wins) <= 2000),
  reflection text check (char_length(reflection) <= 2000),
  energy smallint check (energy between 1 and 5),
  mood smallint check (mood between 1 and 5),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, plan_date)
);

select private.track_updated_at('public.daily_plans');
select private.enable_owner_rls('public.daily_plans');

-- -----------------------------------------------------------------------------
-- Weekly reviews
-- -----------------------------------------------------------------------------

create table public.weekly_reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  week_start date not null,
  went_well text check (char_length(went_well) <= 3000),
  to_improve text check (char_length(to_improve) <= 3000),
  next_focus text check (char_length(next_focus) <= 1000),
  -- Snapshot of the week's numbers at the time of the review.
  stats jsonb not null default '{}'::jsonb check (jsonb_typeof(stats) = 'object'),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, week_start)
);

select private.track_updated_at('public.weekly_reviews');
select private.enable_owner_rls('public.weekly_reviews');

-- -----------------------------------------------------------------------------
-- Goal progress timestamps (triggers run as the signed-in user, so RLS applies)
-- -----------------------------------------------------------------------------

create or replace function private.touch_goal_progress()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_table_name = 'tasks' then
    if new.goal_id is not null and new.status = 'done' and (tg_op = 'INSERT' or old.status is distinct from 'done') then
      update public.goals set progress_updated_at = now() where id = new.goal_id;
    end if;
  elsif tg_table_name = 'milestones' then
    if new.goal_id is not null and new.completed_at is not null and (tg_op = 'INSERT' or old.completed_at is null) then
      update public.goals set progress_updated_at = now() where id = new.goal_id;
    end if;
  elsif tg_table_name = 'habit_logs' then
    if new.kind = 'done' then
      update public.goals g set progress_updated_at = now()
      from public.habits h
      where h.id = new.habit_id and g.id = h.goal_id;
    end if;
  elsif tg_table_name = 'goal_checkins' then
    update public.goals set progress_updated_at = now() where id = new.goal_id;
  end if;
  return null;
end;
$$;

create trigger touch_goal_progress after insert or update of status on public.tasks
  for each row execute function private.touch_goal_progress();
create trigger touch_goal_progress after insert or update of completed_at on public.milestones
  for each row execute function private.touch_goal_progress();
create trigger touch_goal_progress after insert or update on public.habit_logs
  for each row execute function private.touch_goal_progress();
create trigger touch_goal_progress after insert on public.goal_checkins
  for each row execute function private.touch_goal_progress();

create or replace function private.goal_progress_edited()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.metric_current is distinct from old.metric_current
     or new.manual_progress is distinct from old.manual_progress
     or (new.status = 'completed' and old.status is distinct from 'completed') then
    new.progress_updated_at := now();
  end if;
  if new.status = 'completed' and old.status is distinct from 'completed' then
    new.completed_at := coalesce(new.completed_at, now());
  elsif new.status <> 'completed' then
    new.completed_at := null;
  end if;
  return new;
end;
$$;

create trigger goal_progress_edited before update on public.goals
  for each row execute function private.goal_progress_edited();

-- -----------------------------------------------------------------------------
-- Completing and reopening tasks (one transaction each; SECURITY INVOKER, so
-- row-level security limits both to the caller's own tasks)
-- -----------------------------------------------------------------------------

-- Marks a task done. For a recurring task, the series moves to a new task
-- due on p_next_due / planned for p_next_scheduled (computed by the app in the
-- user's time zone), and the checklist is copied with every item unticked.
-- Returns the id of the new occurrence, or null.
create or replace function public.complete_task(
  p_task_id uuid,
  p_next_due date default null,
  p_next_scheduled date default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  t public.tasks;
  next_id uuid;
begin
  select * into t from public.tasks where id = p_task_id for update;
  if not found then
    raise exception 'Task not found' using errcode = 'P0002';
  end if;
  if t.status = 'done' then
    return null;
  end if;

  if t.recurrence_rule is not null and (p_next_due is not null or p_next_scheduled is not null) then
    insert into public.tasks (
      project_id, goal_id, milestone_id, parent_task_id, title, notes, priority,
      due_date, due_time, scheduled_date, estimate_minutes, recurrence_rule,
      recurrence_source_id, tags, position, source
    ) values (
      t.project_id, t.goal_id, t.milestone_id, t.parent_task_id, t.title, t.notes, t.priority,
      p_next_due, case when p_next_due is null then null else t.due_time end, p_next_scheduled,
      t.estimate_minutes, t.recurrence_rule, t.id, t.tags, t.position, t.source
    )
    returning id into next_id;

    insert into public.checklist_items (task_id, content, position)
    select next_id, c.content, c.position from public.checklist_items c where c.task_id = t.id;

    update public.tasks set status = 'done', recurrence_rule = null where id = t.id;
  else
    update public.tasks set status = 'done' where id = t.id;
  end if;

  -- Pending reminders for a finished task are no longer useful.
  update public.reminders
     set dismissed_at = now()
   where entity_type = 'task' and entity_id = t.id and sent_at is null and dismissed_at is null;

  return next_id;
end;
$$;

-- Reopens a completed task. If completing it generated the next occurrence of a
-- recurring series and that occurrence has not been touched since, the
-- occurrence is removed and the series returns to this task. Returns true when
-- an occurrence was removed.
create or replace function public.reopen_task(p_task_id uuid)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  t public.tasks;
  nxt public.tasks;
  removed boolean := false;
begin
  select * into t from public.tasks where id = p_task_id for update;
  if not found then
    raise exception 'Task not found' using errcode = 'P0002';
  end if;
  if t.status <> 'done' then
    return false;
  end if;

  if t.recurrence_rule is null then
    select * into nxt
      from public.tasks
     where recurrence_source_id = t.id and status in ('todo', 'in_progress')
     order by created_at desc
     limit 1
     for update;
    -- Only an untouched occurrence is removed: never one the user edited, ticked
    -- checklist items on, or added subtasks to.
    if found
       and nxt.updated_at = nxt.created_at
       and not exists (select 1 from public.tasks c where c.parent_task_id = nxt.id)
       and not exists (
         select 1 from public.checklist_items c
          where c.task_id = nxt.id and (c.is_done or c.updated_at <> c.created_at)
       ) then
      delete from public.tasks where id = nxt.id;
      update public.tasks set status = 'todo', recurrence_rule = nxt.recurrence_rule where id = t.id;
      removed := true;
    end if;
  end if;

  if not removed then
    update public.tasks set status = 'todo' where id = t.id;
  end if;
  return removed;
end;
$$;

revoke all on function public.complete_task(uuid, date, date) from public, anon;
revoke all on function public.reopen_task(uuid) from public, anon;
grant execute on function public.complete_task(uuid, date, date) to authenticated;
grant execute on function public.reopen_task(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- Reminder delivery. Runs every minute through pg_cron (included in every
-- Supabase plan). It turns due reminders, habit reminders and the daily plan
-- and shutdown nudges into in-app notifications. Nothing is sent outside LifeOS.
-- -----------------------------------------------------------------------------

create or replace function private.deliver_due_reminders()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  delivered integer := 0;
  r record;
  v_title text;
  v_link text;
  v_live boolean;
  v_date date;
  v_time time;
  v_minutes numeric;
  v_week_start date;
  v_done integer;
begin
  -- 1. One-off reminders on tasks, events and custom entries.
  for r in
    select id, user_id, entity_type, entity_id, message
      from public.reminders
     where sent_at is null and dismissed_at is null and remind_at <= now()
     order by remind_at
     limit 500
     for update skip locked
  loop
    v_title := null;
    v_link := null;
    v_live := true;
    if r.entity_type = 'task' then
      select t.title into v_title
        from public.tasks t
       where t.id = r.entity_id and t.user_id = r.user_id and t.status in ('todo', 'in_progress');
      v_live := found;
      v_link := '/tasks/' || r.entity_id::text;
    elsif r.entity_type = 'event' then
      select e.title into v_title
        from public.calendar_events e
       where e.id = r.entity_id and e.user_id = r.user_id;
      v_live := found;
      v_link := '/calendar';
    end if;

    if v_live then
      insert into public.notifications (user_id, kind, title, body, link, entity_type, entity_id)
      values (r.user_id, 'reminder', left(coalesce(v_title, r.message, 'Reminder'), 200), r.message, v_link, r.entity_type, r.entity_id);
      update public.reminders set sent_at = now() where id = r.id;
      delivered := delivered + 1;
    else
      update public.reminders set dismissed_at = now() where id = r.id;
    end if;
  end loop;

  -- 2. Habit reminders, at most once per local day, within two hours of the reminder time.
  for r in
    select h.id, h.user_id, h.name, h.cadence, h.target_count, h.weekdays, h.reminder_time, h.last_reminded_on,
           p.week_starts_on, (now() at time zone p.timezone) as local_now
      from public.habits h
      join public.profiles p on p.id = h.user_id
     where h.archived_at is null
       and h.reminder_time is not null
       and p.timezone in (select name from pg_catalog.pg_timezone_names)
  loop
    v_date := r.local_now::date;
    v_time := r.local_now::time;
    v_minutes := extract(epoch from (v_time - r.reminder_time)) / 60;
    continue when r.last_reminded_on is not null and r.last_reminded_on >= v_date;
    continue when v_minutes < 0 or v_minutes > 120;

    if r.cadence = 'daily' then
      continue when cardinality(r.weekdays) > 0 and not (extract(dow from v_date)::smallint = any (r.weekdays));
      continue when exists (
        select 1 from public.habit_logs l
         where l.habit_id = r.id and l.log_date = v_date and (l.kind = 'skip' or l.count >= r.target_count)
      );
    else
      v_week_start := v_date - ((extract(dow from v_date)::int - r.week_starts_on + 7) % 7);
      select coalesce(sum(l.count), 0) into v_done
        from public.habit_logs l
       where l.habit_id = r.id and l.kind = 'done' and l.log_date between v_week_start and v_date;
      continue when v_done >= r.target_count;
    end if;

    insert into public.notifications (user_id, kind, title, body, link, entity_type, entity_id)
    values (r.user_id, 'reminder', left(r.name, 200), 'Habit reminder', '/habits', 'habit', r.id);
    update public.habits set last_reminded_on = v_date where id = r.id;
    delivered := delivered + 1;
  end loop;

  -- 3. Plan-your-day and shutdown nudges, once per local day each.
  for r in
    select p.id, p.day_starts_at, p.day_ends_at, p.nudge_plan, p.nudge_shutdown,
           p.plan_nudged_on, p.shutdown_nudged_on, (now() at time zone p.timezone) as local_now
      from public.profiles p
     where p.onboarded_at is not null
       and (p.nudge_plan or p.nudge_shutdown)
       and p.timezone in (select name from pg_catalog.pg_timezone_names)
  loop
    v_date := r.local_now::date;
    v_time := r.local_now::time;

    v_minutes := extract(epoch from (v_time - r.day_starts_at)) / 60;
    if r.nudge_plan
       and (r.plan_nudged_on is null or r.plan_nudged_on < v_date)
       and v_minutes between 0 and 120
       and not exists (
         select 1 from public.daily_plans d
          where d.user_id = r.id and d.plan_date = v_date and d.planned_at is not null
       ) then
      insert into public.notifications (user_id, kind, title, body, link)
      values (r.id, 'reminder', 'Plan your day', 'Pick your top tasks and block time for them. It takes two minutes.', '/plan');
      update public.profiles set plan_nudged_on = v_date where id = r.id;
      delivered := delivered + 1;
    end if;

    v_minutes := extract(epoch from (r.day_ends_at - v_time)) / 60;
    if r.nudge_shutdown
       and (r.shutdown_nudged_on is null or r.shutdown_nudged_on < v_date)
       and v_minutes between 0 and 60
       and not exists (
         select 1 from public.daily_plans d
          where d.user_id = r.id and d.plan_date = v_date and d.shutdown_at is not null
       ) then
      insert into public.notifications (user_id, kind, title, body, link)
      values (r.id, 'reminder', 'Time to shut down', 'Review what you finished and move the rest to tomorrow.', '/plan/shutdown');
      update public.profiles set shutdown_nudged_on = v_date where id = r.id;
      delivered := delivered + 1;
    end if;
  end loop;

  return delivered;
end;
$$;

revoke all on function private.deliver_due_reminders() from public;

-- Schedule delivery every minute where pg_cron exists (every Supabase project).
-- Local databases without pg_cron skip this; tests call the function directly.
do $$
begin
  if exists (select 1 from pg_catalog.pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron with schema pg_catalog;
    perform cron.schedule('lifeos-deliver-reminders', '* * * * *', 'select private.deliver_due_reminders()');
  else
    raise notice 'pg_cron is not installed here: reminders will not be delivered automatically.';
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- Indexes for the planner and reviews
-- -----------------------------------------------------------------------------

create index calendar_events_task_idx on public.calendar_events (task_id) where task_id is not null;
create index notifications_user_created_idx on public.notifications (user_id, created_at desc);
