-- =============================================================================
-- LifeOS · 0003 · Knowledge vault (Second Brain)
-- Collections, notes (notes, ideas, links, videos, documents, images), note
-- links for the knowledge graph, and embedding chunks for semantic search.
-- =============================================================================

-- array_to_string() is only STABLE; generated columns need an IMMUTABLE expression.
create or replace function private.tags_to_text(tags text[])
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select coalesce(array_to_string(tags, ' '), '');
$$;

create table public.collections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  parent_id uuid,
  name text not null check (char_length(name) between 1 and 120),
  description text check (char_length(description) <= 1000),
  color text check (color ~ '^#[0-9a-fA-F]{6}$'),
  position double precision not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  check (parent_id is null or parent_id <> id),
  foreign key (parent_id, user_id) references public.collections (id, user_id) on delete cascade
);

create index collections_user_parent_idx on public.collections (user_id, parent_id, position);
select private.track_updated_at('public.collections');
select private.enable_owner_rls('public.collections');

-- A note is any saved piece of knowledge. Uploaded files (PDFs, images) are notes
-- with `file_path` pointing at Supabase Storage and `extracted_text` filled in.
create table public.notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  collection_id uuid,
  kind text not null default 'note'
    check (kind in ('note', 'idea', 'link', 'video', 'research', 'document', 'image', 'snippet')),
  title text not null check (char_length(title) between 1 and 300),
  content text not null default '' check (char_length(content) <= 200000),
  url text check (char_length(url) <= 2000),
  file_path text check (char_length(file_path) <= 1000),
  mime_type text check (char_length(mime_type) <= 200),
  file_size bigint check (file_size >= 0),
  extracted_text text,
  summary text check (char_length(summary) <= 5000),
  summary_generated_at timestamptz,
  tags text[] not null default '{}' check (cardinality(tags) <= 30),
  is_pinned boolean not null default false,
  archived_at timestamptz,
  search tsvector generated always as (
    setweight(to_tsvector('english'::regconfig, coalesce(title, '')), 'A')
    || setweight(to_tsvector('english'::regconfig, coalesce(summary, '')), 'B')
    || setweight(to_tsvector('english'::regconfig, private.tags_to_text(tags)), 'B')
    || setweight(to_tsvector('english'::regconfig, left(coalesce(content, '') || ' ' || coalesce(extracted_text, ''), 500000)), 'C')
  ) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (collection_id, user_id) references public.collections (id, user_id) on delete set null (collection_id)
);

create index notes_user_updated_idx on public.notes (user_id, updated_at desc) where archived_at is null;
create index notes_collection_idx on public.notes (collection_id);
create index notes_search_idx on public.notes using gin (search);
create index notes_tags_idx on public.notes using gin (tags);
create index notes_title_trgm_idx on public.notes using gin (title extensions.gin_trgm_ops);
select private.track_updated_at('public.notes');
select private.enable_owner_rls('public.notes');

-- Directed links between notes (wiki links / "related" connections).
create table public.note_links (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  source_note_id uuid not null,
  target_note_id uuid not null,
  label text check (char_length(label) <= 100),
  created_at timestamptz not null default now(),
  primary key (source_note_id, target_note_id),
  check (source_note_id <> target_note_id),
  foreign key (source_note_id, user_id) references public.notes (id, user_id) on delete cascade,
  foreign key (target_note_id, user_id) references public.notes (id, user_id) on delete cascade
);

create index note_links_target_idx on public.note_links (target_note_id);
select private.enable_owner_rls('public.note_links');

-- Embedding chunks for retrieval-augmented generation. 1024 dimensions works with
-- Voyage (voyage-3.5) and OpenAI text-embedding-3-* (dimensions = 1024).
create table public.knowledge_chunks (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  note_id uuid not null,
  chunk_index integer not null check (chunk_index >= 0),
  content text not null,
  token_count integer check (token_count >= 0),
  embedding extensions.vector(1024),
  embedding_model text,
  created_at timestamptz not null default now(),
  unique (note_id, chunk_index),
  foreign key (note_id, user_id) references public.notes (id, user_id) on delete cascade
);

create index knowledge_chunks_user_idx on public.knowledge_chunks (user_id);
grant usage on sequence public.knowledge_chunks_id_seq to authenticated;
create index knowledge_chunks_embedding_idx on public.knowledge_chunks
  using hnsw (embedding extensions.vector_cosine_ops);
select private.enable_owner_rls('public.knowledge_chunks');

-- Semantic search over the caller's own chunks. SECURITY INVOKER, so RLS applies:
-- a user can only ever match their own knowledge.
create or replace function public.match_knowledge_chunks(
  query_embedding extensions.vector(1024),
  match_count integer default 8,
  min_similarity double precision default 0.2
)
returns table (
  chunk_id bigint,
  note_id uuid,
  note_title text,
  content text,
  similarity double precision
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    c.id,
    c.note_id,
    n.title,
    c.content,
    1 - (c.embedding operator(extensions.<=>) query_embedding) as similarity
  from public.knowledge_chunks c
  join public.notes n on n.id = c.note_id
  where c.embedding is not null
    and n.archived_at is null
    and 1 - (c.embedding operator(extensions.<=>) query_embedding) >= min_similarity
  order by c.embedding operator(extensions.<=>) query_embedding
  limit least(greatest(match_count, 1), 50);
$$;

revoke execute on function public.match_knowledge_chunks(extensions.vector, integer, double precision) from anon, public;
grant execute on function public.match_knowledge_chunks(extensions.vector, integer, double precision) to authenticated;
