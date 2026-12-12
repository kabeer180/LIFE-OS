-- Phase 2 (planning) security and behaviour tests.
-- Run with `npx supabase test db` (or `pg_prove` against any Postgres with the migrations applied).
begin;

create extension if not exists pgtap with schema extensions;

select plan(32);

insert into auth.users (id, email, aud, role, raw_user_meta_data)
values
  ('11111111-1111-1111-1111-111111111111', 'ada@example.com', 'authenticated', 'authenticated',
   '{"display_name": "Ada", "timezone": "Asia/Kolkata"}'),
  ('22222222-2222-2222-2222-222222222222', 'grace@example.com', 'authenticated', 'authenticated', '{}');

update public.profiles set onboarded_at = now(), nudge_shutdown = false where id = '11111111-1111-1111-1111-111111111111';
update public.profiles set nudge_plan = false, nudge_shutdown = false where id = '22222222-2222-2222-2222-222222222222';

create function pg_temp.act_as(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
end;
$$;

create function pg_temp.as_admin() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end;
$$;

-- -----------------------------------------------------------------------------
-- Privileges
-- -----------------------------------------------------------------------------

select ok(
  not has_function_privilege('anon', 'public.complete_task(uuid, date, date)', 'execute'),
  'anon cannot complete tasks'
);
select ok(
  not has_function_privilege('anon', 'public.reopen_task(uuid)', 'execute'),
  'anon cannot reopen tasks'
);
select ok(
  not has_function_privilege('authenticated', 'private.deliver_due_reminders()', 'execute'),
  'signed-in users cannot run reminder delivery'
);
select is(
  (select count(*)::int from pg_tables t
    where t.schemaname = 'public' and t.tablename in ('daily_plans', 'weekly_reviews', 'goal_checkins') and t.rowsecurity),
  3,
  'new planning tables have row level security'
);

-- -----------------------------------------------------------------------------
-- Ada's data
-- -----------------------------------------------------------------------------

select pg_temp.act_as('11111111-1111-1111-1111-111111111111');

insert into public.goals (id, title, progress_mode) values ('aaaaaaaa-0000-0000-0000-000000000001', 'Get fit', 'tasks');
insert into public.daily_plans (plan_date, top_task_ids, intention, planned_at)
values ('2026-01-01', '{}', 'Deep work first', now());
insert into public.weekly_reviews (week_start, went_well) values ('2025-12-29', 'Shipped it');
insert into public.goal_checkins (goal_id, note) values ('aaaaaaaa-0000-0000-0000-000000000001', 'Started');

select throws_ok(
  $$ insert into public.daily_plans (plan_date) values ('2026-01-01') $$,
  '23505', null,
  'one daily plan per day'
);

select throws_ok(
  $$ insert into public.goals (title, progress_mode) values ('bad', 'vibes') $$,
  '23514', null,
  'goal progress mode is validated'
);

-- Recurring task with a checklist.
insert into public.tasks (id, title, due_date, recurrence_rule, goal_id)
values ('aaaaaaaa-0000-0000-0000-000000000010', 'Run', '2026-01-01', 'FREQ=DAILY', 'aaaaaaaa-0000-0000-0000-000000000001');
insert into public.checklist_items (task_id, content, is_done, position)
values ('aaaaaaaa-0000-0000-0000-000000000010', 'Warm up', true, 1),
       ('aaaaaaaa-0000-0000-0000-000000000010', 'Stretch', false, 2);

-- Age the goal's progress timestamp so the trigger's effect is visible.
select pg_temp.as_admin();
update public.goals set progress_updated_at = now() - interval '30 days' where id = 'aaaaaaaa-0000-0000-0000-000000000001';
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');

create temp table next_ids (id uuid);
grant all on next_ids to authenticated;
insert into next_ids select public.complete_task('aaaaaaaa-0000-0000-0000-000000000010', '2026-01-02', null);

select isnt((select id from next_ids), null, 'completing a recurring task creates the next occurrence');

select results_eq(
  $$ select status, recurrence_rule from public.tasks where id = 'aaaaaaaa-0000-0000-0000-000000000010' $$,
  $$ values ('done'::text, null::text) $$,
  'the completed occurrence is done and no longer carries the series'
);

select results_eq(
  $$ select due_date, recurrence_rule, recurrence_source_id, goal_id from public.tasks where id = (select id from next_ids) $$,
  $$ values ('2026-01-02'::date, 'FREQ=DAILY'::text, 'aaaaaaaa-0000-0000-0000-000000000010'::uuid, 'aaaaaaaa-0000-0000-0000-000000000001'::uuid) $$,
  'the next occurrence keeps the rule, the goal and points back to its source'
);

select results_eq(
  $$ select count(*)::int, count(*) filter (where is_done)::int from public.checklist_items where task_id = (select id from next_ids) $$,
  $$ values (2, 0) $$,
  'the checklist is copied with every item unticked'
);

select ok(
  (select progress_updated_at > now() - interval '1 minute' from public.goals where id = 'aaaaaaaa-0000-0000-0000-000000000001'),
  'completing a linked task records goal progress'
);

select is(
  public.complete_task('aaaaaaaa-0000-0000-0000-000000000010', '2026-01-03', null),
  null,
  'completing an already completed task does nothing'
);

select ok(public.reopen_task('aaaaaaaa-0000-0000-0000-000000000010'), 'reopening removes the untouched next occurrence');

select results_eq(
  $$ select status, recurrence_rule from public.tasks where id = 'aaaaaaaa-0000-0000-0000-000000000010' $$,
  $$ values ('todo'::text, 'FREQ=DAILY'::text) $$,
  'the reopened task carries the series again'
);

select is((select count(*)::int from public.tasks where id = (select id from next_ids)), 0, 'the generated occurrence is gone');

-- An occurrence the user has edited is never removed.
delete from next_ids;
insert into next_ids select public.complete_task('aaaaaaaa-0000-0000-0000-000000000010', '2026-01-02', null);
-- Tests run in one transaction where now() does not move, so the occurrence is
-- backdated to make the later edit visible, as it would be in real use.
select pg_temp.as_admin();
update public.tasks set created_at = now() - interval '1 hour' where id = (select id from next_ids);
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
update public.tasks set title = 'Run 5 km' where id = (select id from next_ids);

select ok(not public.reopen_task('aaaaaaaa-0000-0000-0000-000000000010'), 'reopening keeps an edited next occurrence');
select is((select title from public.tasks where id = (select id from next_ids)), 'Run 5 km', 'the edited occurrence is untouched');

-- Goal edits.
update public.goals set status = 'completed' where id = 'aaaaaaaa-0000-0000-0000-000000000001';
select isnt((select completed_at from public.goals where id = 'aaaaaaaa-0000-0000-0000-000000000001'), null, 'completing a goal stamps completed_at');

-- Habit logs.
insert into public.habits (id, name, reminder_time)
values ('aaaaaaaa-0000-0000-0000-000000000020', 'Read', date_trunc('minute', now() at time zone 'Asia/Kolkata')::time);

select throws_ok(
  $$ insert into public.habit_logs (habit_id, log_date, kind) values ('aaaaaaaa-0000-0000-0000-000000000020', '2026-01-01', 'maybe') $$,
  '23514', null,
  'habit log kind is validated'
);

-- -----------------------------------------------------------------------------
-- Grace cannot reach Ada's planning data
-- -----------------------------------------------------------------------------

select pg_temp.act_as('22222222-2222-2222-2222-222222222222');

select is((select count(*)::int from public.daily_plans), 0, 'another user cannot read daily plans');
select is((select count(*)::int from public.weekly_reviews), 0, 'another user cannot read weekly reviews');
select is((select count(*)::int from public.goal_checkins), 0, 'another user cannot read goal check-ins');

select throws_ok(
  $$ insert into public.goal_checkins (goal_id, note) values ('aaaaaaaa-0000-0000-0000-000000000001', 'hijack') $$,
  '23503', null,
  'cannot check in on another user''s goal'
);

select throws_ok(
  $$ select public.complete_task('aaaaaaaa-0000-0000-0000-000000000010') $$,
  'P0002', null,
  'cannot complete another user''s task'
);

select throws_ok(
  $$ select public.reopen_task('aaaaaaaa-0000-0000-0000-000000000010') $$,
  'P0002', null,
  'cannot reopen another user''s task'
);

-- -----------------------------------------------------------------------------
-- Reminder delivery (runs as the database owner, like the scheduled job)
-- -----------------------------------------------------------------------------

select pg_temp.as_admin();

insert into public.tasks (id, user_id, title, status)
values ('aaaaaaaa-0000-0000-0000-000000000030', '11111111-1111-1111-1111-111111111111', 'Submit essay', 'todo'),
       ('aaaaaaaa-0000-0000-0000-000000000031', '11111111-1111-1111-1111-111111111111', 'Old chore', 'done');

insert into public.reminders (id, user_id, entity_type, entity_id, remind_at, message)
values
  ('bbbbbbbb-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'task', 'aaaaaaaa-0000-0000-0000-000000000030', now() - interval '1 minute', 'Due in 15 min'),
  ('bbbbbbbb-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', 'task', 'aaaaaaaa-0000-0000-0000-000000000031', now() - interval '1 minute', 'Due now'),
  ('bbbbbbbb-0000-0000-0000-000000000003', '11111111-1111-1111-1111-111111111111', 'task', 'aaaaaaaa-0000-0000-0000-000000000030', now() + interval '1 day', 'Tomorrow');

-- Ada's day starts this minute, and she has not planned today yet.
update public.profiles
   set day_starts_at = date_trunc('minute', now() at time zone 'Asia/Kolkata')::time
 where id = '11111111-1111-1111-1111-111111111111';

select is(private.deliver_due_reminders(), 3, 'delivers the due task reminder, the habit reminder and the plan nudge');

select results_eq(
  $$ select title, body, link from public.notifications
      where user_id = '11111111-1111-1111-1111-111111111111' and entity_type = 'task' $$,
  $$ values ('Submit essay'::text, 'Due in 15 min'::text, '/tasks/aaaaaaaa-0000-0000-0000-000000000030'::text) $$,
  'a task reminder becomes a notification linking to the task'
);

select results_eq(
  $$ select id, sent_at is not null, dismissed_at is not null from public.reminders order by id $$,
  $$ values ('bbbbbbbb-0000-0000-0000-000000000001'::uuid, true, false),
            ('bbbbbbbb-0000-0000-0000-000000000002'::uuid, false, true),
            ('bbbbbbbb-0000-0000-0000-000000000003'::uuid, false, false) $$,
  'due reminders are marked sent, reminders for finished tasks are dismissed, future ones wait'
);

select is(
  (select count(*)::int from public.notifications where user_id = '11111111-1111-1111-1111-111111111111' and entity_type = 'habit'),
  1,
  'a habit reminder is delivered at its reminder time'
);

select is(
  (select count(*)::int from public.notifications where user_id = '11111111-1111-1111-1111-111111111111' and link = '/plan'),
  1,
  'a plan-your-day nudge is delivered when the day starts'
);

select is(private.deliver_due_reminders(), 0, 'nothing is delivered twice');

select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is((select count(*)::int from public.notifications), 0, 'another user cannot read the notifications');

select * from finish();
rollback;
