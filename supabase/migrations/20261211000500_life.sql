-- =============================================================================
-- LifeOS · 0005 · Career & learning, fitness & health, finance
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Career & learning
-- -----------------------------------------------------------------------------

create table public.subjects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 200),
  code text check (char_length(code) <= 40),
  term text check (char_length(term) <= 60),
  instructor text check (char_length(instructor) <= 120),
  credits numeric(4, 1) check (credits >= 0),
  color text check (color ~ '^#[0-9a-fA-F]{6}$'),
  -- Syllabus outline: [{ "unit": "...", "topics": [{ "name": "...", "status": "todo|learning|done", "confidence": 1-5 }] }]
  syllabus jsonb not null default '[]'::jsonb check (jsonb_typeof(syllabus) = 'array'),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);

select private.track_updated_at('public.subjects');
select private.enable_owner_rls('public.subjects');

create table public.assessments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  subject_id uuid,
  kind text not null default 'assignment'
    check (kind in ('assignment', 'exam', 'quiz', 'lab', 'project', 'presentation')),
  title text not null check (char_length(title) between 1 and 200),
  due_at timestamptz,
  weight numeric(5, 2) check (weight between 0 and 100),
  max_score numeric(8, 2) check (max_score > 0),
  score numeric(8, 2) check (score >= 0),
  status text not null default 'upcoming'
    check (status in ('upcoming', 'in_progress', 'submitted', 'graded', 'missed')),
  notes text check (char_length(notes) <= 5000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (subject_id, user_id) references public.subjects (id, user_id) on delete cascade
);

create index assessments_user_due_idx on public.assessments (user_id, due_at);
select private.track_updated_at('public.assessments');
select private.enable_owner_rls('public.assessments');

create table public.learning_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  subject_id uuid,
  topic text not null check (char_length(topic) between 1 and 200),
  kind text not null default 'study'
    check (kind in ('study', 'revision', 'lecture', 'course', 'practice', 'reading', 'video')),
  session_date date not null,
  minutes integer not null check (minutes between 1 and 1440),
  confidence smallint check (confidence between 1 and 5),
  resource_url text check (char_length(resource_url) <= 1000),
  notes text check (char_length(notes) <= 5000),
  source text not null default 'manual' check (source in ('manual', 'timer', 'integration')),
  created_at timestamptz not null default now(),
  foreign key (subject_id, user_id) references public.subjects (id, user_id) on delete set null (subject_id)
);

create index learning_sessions_user_date_idx on public.learning_sessions (user_id, session_date desc);
select private.enable_owner_rls('public.learning_sessions');

create table public.coding_problems (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  platform text not null default 'leetcode'
    check (platform in ('leetcode', 'codeforces', 'codechef', 'atcoder', 'hackerrank', 'geeksforgeeks', 'other')),
  external_id text check (char_length(external_id) <= 100),
  title text not null check (char_length(title) between 1 and 300),
  url text check (char_length(url) <= 1000),
  difficulty text check (difficulty in ('easy', 'medium', 'hard')),
  rating integer check (rating between 0 and 5000),
  topics text[] not null default '{}' check (cardinality(topics) <= 20),
  status text not null default 'todo' check (status in ('todo', 'attempted', 'solved', 'revisit')),
  attempts smallint not null default 0 check (attempts >= 0),
  time_spent_minutes integer check (time_spent_minutes >= 0),
  solved_at timestamptz,
  next_review_on date,
  notes text check (char_length(notes) <= 10000),
  source text not null default 'manual' check (source in ('manual', 'integration')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index coding_problems_external_idx
  on public.coding_problems (user_id, platform, external_id) where external_id is not null;
create index coding_problems_user_status_idx on public.coding_problems (user_id, status);
create index coding_problems_topics_idx on public.coding_problems using gin (topics);
select private.track_updated_at('public.coding_problems');
select private.enable_owner_rls('public.coding_problems');

create table public.contest_results (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  platform text not null check (char_length(platform) between 1 and 40),
  contest_name text not null check (char_length(contest_name) between 1 and 200),
  contest_date date not null,
  rank integer check (rank > 0),
  rating_before integer,
  rating_after integer,
  problems_solved smallint check (problems_solved >= 0),
  source text not null default 'manual' check (source in ('manual', 'integration')),
  created_at timestamptz not null default now()
);

create index contest_results_user_date_idx on public.contest_results (user_id, contest_date desc);
select private.enable_owner_rls('public.contest_results');

create table public.resumes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  label text not null check (char_length(label) between 1 and 120),
  target_role text check (char_length(target_role) <= 120),
  file_path text check (char_length(file_path) <= 1000),
  notes text check (char_length(notes) <= 2000),
  is_primary boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);

create unique index resumes_one_primary_idx on public.resumes (user_id) where is_primary;
select private.track_updated_at('public.resumes');
select private.enable_owner_rls('public.resumes');

create table public.job_applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  resume_id uuid,
  company text not null check (char_length(company) between 1 and 200),
  role_title text not null check (char_length(role_title) between 1 and 200),
  kind text not null default 'internship' check (kind in ('internship', 'full_time', 'part_time', 'contract', 'research')),
  location text check (char_length(location) <= 200),
  url text check (char_length(url) <= 1000),
  status text not null default 'wishlist'
    check (status in ('wishlist', 'applied', 'assessment', 'interviewing', 'offer', 'accepted', 'rejected', 'withdrawn')),
  applied_on date,
  next_step text check (char_length(next_step) <= 300),
  next_step_on date,
  notes text check (char_length(notes) <= 10000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (resume_id, user_id) references public.resumes (id, user_id) on delete set null (resume_id)
);

create index job_applications_user_status_idx on public.job_applications (user_id, status);
select private.track_updated_at('public.job_applications');
select private.enable_owner_rls('public.job_applications');

-- -----------------------------------------------------------------------------
-- Fitness & health
-- -----------------------------------------------------------------------------

create table public.workouts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  workout_type text not null default 'strength'
    check (workout_type in ('strength', 'cardio', 'mobility', 'sport', 'other')),
  started_at timestamptz not null,
  duration_minutes integer check (duration_minutes between 1 and 1440),
  perceived_effort smallint check (perceived_effort between 1 and 10),
  notes text check (char_length(notes) <= 5000),
  source text not null default 'manual' check (source in ('manual', 'integration')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);

create index workouts_user_started_idx on public.workouts (user_id, started_at desc);
select private.track_updated_at('public.workouts');
select private.enable_owner_rls('public.workouts');

create table public.workout_sets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  workout_id uuid not null,
  exercise text not null check (char_length(exercise) between 1 and 120),
  set_index smallint not null default 1 check (set_index >= 1),
  reps smallint check (reps >= 0),
  weight_kg numeric(6, 2) check (weight_kg >= 0),
  distance_km numeric(7, 3) check (distance_km >= 0),
  duration_seconds integer check (duration_seconds >= 0),
  created_at timestamptz not null default now(),
  foreign key (workout_id, user_id) references public.workouts (id, user_id) on delete cascade
);

create index workout_sets_workout_idx on public.workout_sets (workout_id, set_index);
create index workout_sets_user_exercise_idx on public.workout_sets (user_id, exercise);
select private.enable_owner_rls('public.workout_sets');

create table public.body_metrics (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  measured_on date not null,
  weight_kg numeric(5, 2) check (weight_kg > 0),
  body_fat_pct numeric(4, 1) check (body_fat_pct between 0 and 100),
  waist_cm numeric(5, 1) check (waist_cm > 0),
  notes text check (char_length(notes) <= 1000),
  source text not null default 'manual' check (source in ('manual', 'integration')),
  created_at timestamptz not null default now(),
  unique (user_id, measured_on)
);

select private.enable_owner_rls('public.body_metrics');

-- One row per day: sleep, water, steps, nutrition.
create table public.daily_health (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  log_date date not null,
  sleep_minutes integer check (sleep_minutes between 0 and 1440),
  sleep_quality smallint check (sleep_quality between 1 and 5),
  water_ml integer check (water_ml between 0 and 20000),
  steps integer check (steps between 0 and 200000),
  calories integer check (calories between 0 and 20000),
  protein_g numeric(6, 1) check (protein_g between 0 and 1000),
  notes text check (char_length(notes) <= 2000),
  source text not null default 'manual' check (source in ('manual', 'integration')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, log_date)
);

select private.track_updated_at('public.daily_health');
select private.enable_owner_rls('public.daily_health');

-- -----------------------------------------------------------------------------
-- Finance (manual tracking only; no bank connections)
-- -----------------------------------------------------------------------------

create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  amount numeric(14, 2) not null check (amount >= 0),
  currency text not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  billing_cycle text not null default 'monthly' check (billing_cycle in ('weekly', 'monthly', 'quarterly', 'yearly')),
  category text not null default 'subscriptions' check (char_length(category) between 1 and 60),
  next_renewal_on date,
  url text check (char_length(url) <= 1000),
  status text not null default 'active' check (status in ('active', 'paused', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);

select private.track_updated_at('public.subscriptions');
select private.enable_owner_rls('public.subscriptions');

create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  subscription_id uuid,
  kind text not null default 'expense' check (kind in ('expense', 'income')),
  amount numeric(14, 2) not null check (amount > 0),
  currency text not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  category text not null default 'other' check (char_length(category) between 1 and 60),
  merchant text check (char_length(merchant) <= 200),
  note text check (char_length(note) <= 1000),
  occurred_on date not null,
  receipt_path text check (char_length(receipt_path) <= 1000),
  source text not null default 'manual' check (source in ('manual', 'import', 'integration')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (subscription_id, user_id) references public.subscriptions (id, user_id) on delete set null (subscription_id)
);

create index transactions_user_date_idx on public.transactions (user_id, occurred_on desc);
create index transactions_user_category_idx on public.transactions (user_id, category, occurred_on);
select private.track_updated_at('public.transactions');
select private.enable_owner_rls('public.transactions');

create table public.budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  category text not null check (char_length(category) between 1 and 60),
  -- First day of the month the budget applies to.
  month date not null check (extract(day from month) = 1),
  amount numeric(14, 2) not null check (amount >= 0),
  currency text not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, category, month)
);

select private.track_updated_at('public.budgets');
select private.enable_owner_rls('public.budgets');

create table public.savings_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  goal_id uuid,
  name text not null check (char_length(name) between 1 and 120),
  target_amount numeric(14, 2) not null check (target_amount > 0),
  current_amount numeric(14, 2) not null default 0 check (current_amount >= 0),
  currency text not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  target_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (goal_id, user_id) references public.goals (id, user_id) on delete set null (goal_id)
);

select private.track_updated_at('public.savings_goals');
select private.enable_owner_rls('public.savings_goals');
