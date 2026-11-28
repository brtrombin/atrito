-- Atrito v1: durable editorial data model.
-- Public repository contains schema only; personal rows and secrets stay in Supabase/Vercel.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  locale text not null default 'pt-BR',
  timezone text not null default 'America/Sao_Paulo',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.preference_versions (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  version integer not null,
  config_json jsonb not null,
  source_hash text,
  created_at timestamptz not null default now(),
  unique (profile_id, version)
);

create table if not exists public.editorial_rules (
  id uuid primary key default gen_random_uuid(),
  version integer not null unique,
  rules_json jsonb not null,
  created_at timestamptz not null default now()
);

create table if not exists public.sources (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  url text not null unique,
  type text not null check (type in ('rss', 'website', 'institution', 'search')),
  region text,
  enabled boolean not null default true,
  trust_level text not null default 'medium' check (trust_level in ('high', 'medium', 'low')),
  last_checked_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.source_fetches (
  id uuid primary key default gen_random_uuid(),
  source_id uuid references public.sources(id) on delete set null,
  status text not null check (status in ('running', 'succeeded', 'failed', 'skipped')),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  http_status integer,
  error text
);

create table if not exists public.articles (
  id uuid primary key default gen_random_uuid(),
  canonical_url text not null unique,
  title text not null,
  source_id uuid references public.sources(id) on delete set null,
  source_name text not null,
  published_at timestamptz,
  first_seen_at timestamptz not null default now(),
  raw_excerpt text,
  content_hash text,
  region text,
  kind text not null check (kind in ('news', 'essay')),
  metadata jsonb not null default '{}'::jsonb
);

create table if not exists public.article_scores (
  article_id uuid not null references public.articles(id) on delete cascade,
  preference_version_id uuid not null references public.preference_versions(id) on delete cascade,
  score numeric not null,
  reasons_json jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  primary key (article_id, preference_version_id)
);

create table if not exists public.article_feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  article_id uuid not null references public.articles(id) on delete cascade,
  rating smallint not null check (rating between 0 and 5),
  created_at timestamptz not null default now(),
  unique (user_id, article_id)
);

create table if not exists public.cultural_events (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  starts_on date not null,
  ends_on date,
  starts_at timestamptz,
  venue text not null,
  address text,
  category text not null,
  price_text text,
  description text not null,
  url text not null,
  source_name text not null,
  confidence text not null check (confidence in ('high', 'medium', 'unconfirmed')),
  verified_at timestamptz not null default now(),
  status text not null default 'scheduled' check (status in ('scheduled', 'cancelled', 'postponed'))
);

create table if not exists public.personal_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  starts_at timestamptz,
  ends_at timestamptz,
  event_date date not null,
  location text,
  notes text,
  source text,
  synced_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.editions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  issue_date date not null,
  status text not null default 'draft' check (status in ('draft', 'partial', 'published', 'failed')),
  intro text not null default '',
  region_intros jsonb not null default '{}'::jsonb,
  preference_version_id uuid references public.preference_versions(id) on delete set null,
  errors jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  published_at timestamptz,
  unique (user_id, issue_date)
);

create table if not exists public.edition_articles (
  edition_id uuid not null references public.editions(id) on delete cascade,
  article_id uuid not null references public.articles(id) on delete restrict,
  section text not null check (section in ('news', 'essay')),
  position integer not null,
  summary text not null default '',
  translated_title text,
  original_title text,
  reading_minutes integer,
  primary key (edition_id, article_id),
  unique (edition_id, section, position)
);

create table if not exists public.edition_events (
  edition_id uuid not null references public.editions(id) on delete cascade,
  event_id uuid not null references public.cultural_events(id) on delete restrict,
  position integer not null,
  editorial_note text,
  primary key (edition_id, event_id),
  unique (edition_id, position)
);

create table if not exists public.edition_personal_events (
  edition_id uuid not null references public.editions(id) on delete cascade,
  personal_event_id uuid not null references public.personal_events(id) on delete cascade,
  position integer not null,
  primary key (edition_id, personal_event_id),
  unique (edition_id, position)
);

create table if not exists public.workflow_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  issue_date date not null,
  status text not null default 'pending' check (status in ('pending', 'running', 'succeeded', 'partial', 'failed', 'retrying')),
  current_step text,
  idempotency_key text not null unique,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  error_summary text,
  unique (user_id, issue_date)
);

create table if not exists public.workflow_steps (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.workflow_runs(id) on delete cascade,
  step_name text not null,
  status text not null default 'pending' check (status in ('pending', 'running', 'succeeded', 'failed', 'skipped', 'retrying')),
  attempt integer not null default 0,
  input_hash text,
  output_ref text,
  error_summary text,
  started_at timestamptz,
  finished_at timestamptz,
  unique (run_id, step_name)
);

create table if not exists public.provider_usage (
  id uuid primary key default gen_random_uuid(),
  run_id uuid references public.workflow_runs(id) on delete set null,
  provider text not null,
  operation text not null,
  model text,
  input_tokens integer,
  output_tokens integer,
  estimated_cost numeric,
  created_at timestamptz not null default now()
);

create table if not exists public.audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references auth.users(id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists articles_published_at_idx on public.articles(published_at desc);
create index if not exists cultural_events_starts_on_idx on public.cultural_events(starts_on);
create index if not exists editions_issue_date_idx on public.editions(issue_date desc);
create index if not exists workflow_runs_status_idx on public.workflow_runs(status, started_at);

-- Every exposed table is protected. Admin-only workflow tables have no client policies.
alter table public.profiles enable row level security;
alter table public.preference_versions enable row level security;
alter table public.editorial_rules enable row level security;
alter table public.sources enable row level security;
alter table public.source_fetches enable row level security;
alter table public.articles enable row level security;
alter table public.article_scores enable row level security;
alter table public.article_feedback enable row level security;
alter table public.cultural_events enable row level security;
alter table public.personal_events enable row level security;
alter table public.editions enable row level security;
alter table public.edition_articles enable row level security;
alter table public.edition_events enable row level security;
alter table public.edition_personal_events enable row level security;
alter table public.workflow_runs enable row level security;
alter table public.workflow_steps enable row level security;
alter table public.provider_usage enable row level security;
alter table public.audit_log enable row level security;

create policy "profiles owner read" on public.profiles for select to authenticated using (id = auth.uid());
create policy "profiles owner update" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
create policy "preferences owner read" on public.preference_versions for select to authenticated using (profile_id = auth.uid());
create policy "preferences owner insert" on public.preference_versions for insert to authenticated with check (profile_id = auth.uid());
create policy "sources authenticated read" on public.sources for select to authenticated using (true);
create policy "articles authenticated read" on public.articles for select to authenticated using (true);
create policy "scores owner read" on public.article_scores for select to authenticated using (
  exists (select 1 from public.preference_versions p where p.id = preference_version_id and p.profile_id = auth.uid())
);
create policy "feedback owner read" on public.article_feedback for select to authenticated using (user_id = auth.uid());
create policy "feedback owner insert" on public.article_feedback for insert to authenticated with check (user_id = auth.uid());
create policy "feedback owner update" on public.article_feedback for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "cultural events authenticated read" on public.cultural_events for select to authenticated using (true);
create policy "personal events owner read" on public.personal_events for select to authenticated using (user_id = auth.uid());
create policy "personal events owner write" on public.personal_events for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "editions owner read" on public.editions for select to authenticated using (user_id = auth.uid());
create policy "edition articles owner read" on public.edition_articles for select to authenticated using (
  exists (select 1 from public.editions e where e.id = edition_id and e.user_id = auth.uid())
);
create policy "edition events owner read" on public.edition_events for select to authenticated using (
  exists (select 1 from public.editions e where e.id = edition_id and e.user_id = auth.uid())
);
create policy "edition personal events owner read" on public.edition_personal_events for select to authenticated using (
  exists (select 1 from public.editions e where e.id = edition_id and e.user_id = auth.uid())
);

-- RSS is served by the server and must explicitly omit personal_events.
