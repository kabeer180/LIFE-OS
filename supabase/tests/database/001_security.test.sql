-- Security and integrity tests for the LifeOS schema.
-- Run with `npx supabase test db` (or `pg_prove` against any Postgres with the migrations applied).
begin;

create extension if not exists pgtap with schema extensions;

select plan(29);

-- -----------------------------------------------------------------------------
-- Fixtures: two users. Profiles must be created by the auth trigger.
-- -----------------------------------------------------------------------------

insert into auth.users (id, email, aud, role, raw_user_meta_data)
values
  ('11111111-1111-1111-1111-111111111111', 'ada@example.com', 'authenticated', 'authenticated',
   '{"display_name": "Ada", "timezone": "Asia/Kolkata"}'),
  ('22222222-2222-2222-2222-222222222222', 'grace@example.com', 'authenticated', 'authenticated', '{}');

create function pg_temp.act_as(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
end;
$$;

-- -----------------------------------------------------------------------------
-- Structural guarantees
-- -----------------------------------------------------------------------------

select is(
  (select count(*)::int from pg_tables where schemaname = 'public' and not rowsecurity),
  0,
  'every public table has row level security enabled'
);

select is(
  (select count(*)::int from pg_tables t
   where t.schemaname = 'public'
     and has_table_privilege('anon', format('%I.%I', t.schemaname, t.tablename), 'select')),
  0,
  'the anon role cannot read any public table'
);

select ok(
  not has_table_privilege('authenticated', 'public.integration_credentials', 'select'),
  'signed-in users cannot read integration credentials'
);

select ok(
  not has_function_privilege('anon', 'public.match_knowledge_chunks(extensions.vector, integer, double precision)', 'execute'),
  'anon cannot call semantic search'
);

-- -----------------------------------------------------------------------------
-- Profile bootstrap
-- -----------------------------------------------------------------------------

select results_eq(
  $$ select display_name, timezone from public.profiles where id = '11111111-1111-1111-1111-111111111111' $$,
  $$ values ('Ada'::text, 'Asia/Kolkata'::text) $$,
  'sign-up creates a profile from user metadata'
);

select is(
  (select timezone from public.profiles where id = '22222222-2222-2222-2222-222222222222'),
  'UTC',
  'profile timezone defaults to UTC'
);

-- -----------------------------------------------------------------------------
-- User A creates data; user_id defaults to auth.uid()
-- -----------------------------------------------------------------------------

select pg_temp.act_as('11111111-1111-1111-1111-111111111111');

insert into public.goals (id, title, category) values ('aaaaaaaa-0000-0000-0000-000000000001', 'Ship LifeOS', 'projects');
insert into public.projects (id, name, goal_id) values ('aaaaaaaa-0000-0000-0000-000000000002', 'LifeOS v1', 'aaaaaaaa-0000-0000-0000-000000000001');
insert into public.tasks (id, title, project_id, priority, due_date)
values ('aaaaaaaa-0000-0000-0000-000000000003', 'Design schema', 'aaaaaaaa-0000-0000-0000-000000000002', 3, current_date);
insert into public.notes (id, title, content, tags) values ('aaaaaaaa-0000-0000-0000-000000000004', 'Vector search', 'pgvector stores embeddings', '{ai,databases}');
insert into public.activity_log (action, entity_type, summary) values ('task.created', 'task', 'Created Design schema');

select is(
  (select user_id from public.tasks where id = 'aaaaaaaa-0000-0000-0000-000000000003'),
  '11111111-1111-1111-1111-111111111111'::uuid,
  'user_id defaults to the signed-in user'
);

select is((select count(*)::int from public.tasks), 1, 'owner sees their task');

select is(
  (select count(*)::int from public.profiles),
  1,
  'a user can only see their own profile'
);

-- Completion timestamp follows status.
update public.tasks set status = 'done' where id = 'aaaaaaaa-0000-0000-0000-000000000003';
select isnt(
  (select completed_at from public.tasks where id = 'aaaaaaaa-0000-0000-0000-000000000003'),
  null,
  'completing a task stamps completed_at'
);

update public.tasks set status = 'todo' where id = 'aaaaaaaa-0000-0000-0000-000000000003';
select is(
  (select completed_at from public.tasks where id = 'aaaaaaaa-0000-0000-0000-000000000003'),
  null,
  'reopening a task clears completed_at'
);

-- Full-text search vector is maintained automatically.
select is(
  (select count(*)::int from public.notes where search @@ websearch_to_tsquery('english', 'embeddings')),
  1,
  'notes are full-text searchable by content'
);

select is(
  (select count(*)::int from public.notes where search @@ websearch_to_tsquery('english', 'databases')),
  1,
  'notes are full-text searchable by tag'
);

-- Activity log is append-only: signed-in users have no UPDATE or DELETE privilege.
select throws_ok(
  $$ update public.activity_log set summary = 'tampered' $$,
  '42501',
  null,
  'activity log entries cannot be edited'
);

select throws_ok(
  $$ delete from public.activity_log $$,
  '42501',
  null,
  'activity log entries cannot be deleted'
);

-- One running timer at a time.
insert into public.time_entries (category, started_at) values ('coding', now() - interval '30 minutes');
select throws_ok(
  $$ insert into public.time_entries (category, started_at) values ('study', now()) $$,
  '23505',
  null,
  'only one timer can run at a time'
);

update public.time_entries set ended_at = started_at + interval '25 minutes';
select is((select duration_minutes from public.time_entries limit 1), 25, 'time entry duration is computed');

-- Semantic search only returns the caller's chunks.
insert into public.knowledge_chunks (note_id, chunk_index, content, embedding)
values ('aaaaaaaa-0000-0000-0000-000000000004', 0, 'pgvector stores embeddings',
        array_fill(0.1::real, array[1024])::extensions.vector);

select is(
  (select count(*)::int from public.match_knowledge_chunks(array_fill(0.1::real, array[1024])::extensions.vector, 5, 0.5)),
  1,
  'owner can retrieve their knowledge chunks'
);

-- -----------------------------------------------------------------------------
-- User B cannot see, change or attach to user A's data
-- -----------------------------------------------------------------------------

select pg_temp.act_as('22222222-2222-2222-2222-222222222222');

select is((select count(*)::int from public.tasks), 0, 'another user cannot read the task');
select is((select count(*)::int from public.goals), 0, 'another user cannot read the goal');
select is((select count(*)::int from public.notes), 0, 'another user cannot read the note');
select is((select count(*)::int from public.activity_log), 0, 'another user cannot read the activity log');

select is(
  (select count(*)::int from public.match_knowledge_chunks(array_fill(0.1::real, array[1024])::extensions.vector, 5, 0.5)),
  0,
  'another user cannot retrieve the knowledge chunks'
);

update public.tasks set title = 'hijacked' where id = 'aaaaaaaa-0000-0000-0000-000000000003';
delete from public.projects where id = 'aaaaaaaa-0000-0000-0000-000000000002';

select throws_ok(
  $$ insert into public.tasks (title, user_id) values ('spoofed', '11111111-1111-1111-1111-111111111111') $$,
  '42501',
  null,
  'cannot create rows for another user'
);

select throws_ok(
  $$ insert into public.tasks (title, project_id) values ('attach', 'aaaaaaaa-0000-0000-0000-000000000002') $$,
  '23503',
  null,
  'cannot attach a task to another user''s project'
);

select throws_ok(
  $$ insert into public.milestones (title, goal_id) values ('attach', 'aaaaaaaa-0000-0000-0000-000000000001') $$,
  '23503',
  null,
  'cannot attach a milestone to another user''s goal'
);

select throws_ok(
  $$ select * from public.integration_credentials $$,
  '42501',
  null,
  'integration credentials are not readable by signed-in users'
);

-- Back to user A: their data is untouched.
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');

select is(
  (select title from public.tasks where id = 'aaaaaaaa-0000-0000-0000-000000000003'),
  'Design schema',
  'another user could not modify the task'
);

select is(
  (select count(*)::int from public.projects),
  1,
  'another user could not delete the project'
);

select * from finish();
rollback;
