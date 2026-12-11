-- =============================================================================
-- LifeOS · 0004 · Assistant (Jarvis)
-- Conversations, messages, long-term memories, and the action queue that holds
-- every tool call the assistant proposes (approval + execution log).
-- =============================================================================

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null default 'New conversation' check (char_length(title) between 1 and 200),
  -- The page the conversation was started from (e.g. '/tasks'), used for context.
  context_page text check (char_length(context_page) <= 200),
  is_pinned boolean not null default false,
  archived_at timestamptz,
  last_message_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);

create index conversations_user_recent_idx on public.conversations (user_id, last_message_at desc nulls last);
select private.track_updated_at('public.conversations');
select private.enable_owner_rls('public.conversations');

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  conversation_id uuid not null,
  role text not null check (role in ('user', 'assistant', 'tool')),
  -- Provider content blocks (text, tool_use, tool_result ...) stored verbatim.
  content jsonb not null check (jsonb_typeof(content) = 'array'),
  -- Plain-text rendering used for display and search.
  text_content text,
  model text,
  input_tokens integer check (input_tokens >= 0),
  output_tokens integer check (output_tokens >= 0),
  created_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (conversation_id, user_id) references public.conversations (id, user_id) on delete cascade
);

create index messages_conversation_idx on public.messages (conversation_id, created_at);
select private.enable_owner_rls('public.messages');

-- Long-term memory the assistant may use. Fully inspectable and deletable by the user.
create table public.ai_memories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null default 'fact' check (kind in ('preference', 'fact', 'goal', 'context', 'instruction')),
  content text not null check (char_length(content) between 1 and 2000),
  -- 'user' = the user wrote or confirmed it; 'assistant' = inferred by the assistant.
  source text not null default 'user' check (source in ('user', 'assistant')),
  importance smallint not null default 3 check (importance between 1 and 5),
  embedding extensions.vector(1024),
  last_used_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index ai_memories_user_idx on public.ai_memories (user_id, importance desc);
select private.track_updated_at('public.ai_memories');
select private.enable_owner_rls('public.ai_memories');

-- Every tool call the assistant (or an automation) wants to make. Read-only calls
-- run immediately and are logged; sensitive calls wait here for approval.
create table public.ai_actions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  conversation_id uuid,
  message_id uuid,
  tool_name text not null check (char_length(tool_name) between 1 and 100),
  arguments jsonb not null default '{}'::jsonb,
  risk text not null default 'write' check (risk in ('read', 'write', 'sensitive')),
  status text not null default 'proposed'
    check (status in ('proposed', 'approved', 'rejected', 'executed', 'failed', 'expired')),
  -- Short human-readable description shown on the approval card.
  summary text check (char_length(summary) <= 500),
  result jsonb,
  error text check (char_length(error) <= 4000),
  requested_by text not null default 'assistant' check (requested_by in ('assistant', 'automation')),
  requested_at timestamptz not null default now(),
  decided_at timestamptz,
  executed_at timestamptz,
  foreign key (conversation_id, user_id) references public.conversations (id, user_id) on delete set null (conversation_id),
  foreign key (message_id, user_id) references public.messages (id, user_id) on delete set null (message_id)
);

create index ai_actions_user_pending_idx on public.ai_actions (user_id, requested_at desc) where status = 'proposed';
create index ai_actions_user_recent_idx on public.ai_actions (user_id, requested_at desc);
select private.enable_owner_rls('public.ai_actions');
