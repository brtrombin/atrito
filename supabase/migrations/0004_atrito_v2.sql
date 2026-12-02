-- Migração aditiva Atrito v2, sem alterar tabelas antigas.
create extension if not exists pgcrypto;
create table if not exists public.atrito_v2_profiles(user_id uuid primary key references auth.users(id) on delete cascade,locale text not null default 'pt-BR',timezone text not null default 'America/Sao_Paulo',created_at timestamptz not null default now());
create table if not exists public.atrito_v2_preferences(id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users(id) on delete cascade,version integer not null,config_json jsonb not null default '{}'::jsonb,created_at timestamptz not null default now(),unique(user_id,version));
create table if not exists public.atrito_v2_editions(id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users(id) on delete cascade,issue_date date not null,intro text not null,section_editorials jsonb not null default '{}'::jsonb,status text not null default 'draft' check(status in('draft','generating','published','failed')),source_basis jsonb not null default '[]'::jsonb,published_at timestamptz,created_at timestamptz not null default now(),updated_at timestamptz not null default now(),unique(user_id,issue_date));
create table if not exists public.atrito_v2_articles(id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users(id) on delete cascade,canonical_url text not null,title text not null,original_title text,source_name text not null,published_at timestamptz not null,region text not null check(region in('rs','brazil','latin_america','world')),kind text not null check(kind in('news','essay','article','video')),summary text not null,why_relevant text not null default '',created_at timestamptz not null default now(),updated_at timestamptz not null default now(),unique(user_id,canonical_url));
create table if not exists public.atrito_v2_edition_articles(edition_id uuid not null references public.atrito_v2_editions(id) on delete cascade,article_id uuid not null references public.atrito_v2_articles(id) on delete cascade,section_key text not null check(section_key in('rs','brazil','world','essays','discoveries')),position integer not null default 0,primary key(edition_id,article_id));
create table if not exists public.atrito_v2_cultural_events(id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users(id) on delete cascade,edition_id uuid not null references public.atrito_v2_editions(id) on delete cascade,title text not null,starts_on date not null,ends_on date,starts_at time,venue text not null,address text,category text not null default 'Cultura',price_text text,description text not null default '',url text not null,source_name text not null,confidence text not null check(confidence in('high','medium','unconfirmed')),verified_at timestamptz not null default now());
create table if not exists public.atrito_v2_personal_events(id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users(id) on delete cascade,source_key text not null,title text not null,event_date date not null,starts_at timestamptz,ends_at timestamptz,location text,source text not null default 'icloud',updated_at timestamptz not null default now(),unique(user_id,source_key));
create table if not exists public.atrito_v2_article_reads(user_id uuid not null references auth.users(id) on delete cascade,article_id uuid not null references public.atrito_v2_articles(id) on delete cascade,read_at timestamptz not null default now(),primary key(user_id,article_id));
create table if not exists public.atrito_v2_dashboard_snapshots(id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users(id) on delete cascade,issue_date date not null,payload jsonb not null default '{}'::jsonb,fetched_at timestamptz not null default now(),unique(user_id,issue_date));
create table if not exists public.atrito_v2_saved_articles(user_id uuid not null references auth.users(id) on delete cascade,article_id uuid not null references public.atrito_v2_articles(id) on delete cascade,created_at timestamptz not null default now(),primary key(user_id,article_id));
create table if not exists public.atrito_v2_article_feedback(user_id uuid not null references auth.users(id) on delete cascade,article_id uuid not null references public.atrito_v2_articles(id) on delete cascade,rating integer not null check(rating between 1 and 5),created_at timestamptz not null default now(),updated_at timestamptz not null default now(),primary key(user_id,article_id));
create table if not exists public.atrito_v2_workflow_runs(id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users(id) on delete cascade,issue_date date not null,status text not null default 'queued' check(status in('queued','running','succeeded','failed')),current_step text not null default 'queued',attempts integer not null default 0,started_at timestamptz,finished_at timestamptz,error_message text,created_at timestamptz not null default now(),unique(user_id,issue_date));
create index if not exists atrito_v2_editions_date_idx on public.atrito_v2_editions(user_id,issue_date desc);
create index if not exists atrito_v2_articles_date_idx on public.atrito_v2_articles(user_id,published_at desc);
create index if not exists atrito_v2_personal_date_idx on public.atrito_v2_personal_events(user_id,event_date);
create index if not exists atrito_v2_culture_date_idx on public.atrito_v2_cultural_events(edition_id,starts_on);
alter table public.atrito_v2_profiles enable row level security;
alter table public.atrito_v2_preferences enable row level security;
alter table public.atrito_v2_editions enable row level security;
alter table public.atrito_v2_articles enable row level security;
alter table public.atrito_v2_edition_articles enable row level security;
alter table public.atrito_v2_cultural_events enable row level security;
alter table public.atrito_v2_personal_events enable row level security;
alter table public.atrito_v2_article_reads enable row level security;
alter table public.atrito_v2_dashboard_snapshots enable row level security;
alter table public.atrito_v2_saved_articles enable row level security;
alter table public.atrito_v2_article_feedback enable row level security;
alter table public.atrito_v2_workflow_runs enable row level security;
drop policy if exists "v2 profile owner" on public.atrito_v2_profiles;
create policy "v2 profile owner" on public.atrito_v2_profiles for all using(auth.uid()=user_id) with check(auth.uid()=user_id);
drop policy if exists "v2 preferences owner" on public.atrito_v2_preferences;
create policy "v2 preferences owner" on public.atrito_v2_preferences for all using(auth.uid()=user_id) with check(auth.uid()=user_id);
drop policy if exists "v2 edition owner" on public.atrito_v2_editions;
create policy "v2 edition owner" on public.atrito_v2_editions for select using(auth.uid()=user_id);
drop policy if exists "v2 article owner" on public.atrito_v2_articles;
create policy "v2 article owner" on public.atrito_v2_articles for select using(auth.uid()=user_id);
drop policy if exists "v2 edition links owner" on public.atrito_v2_edition_articles;
create policy "v2 edition links owner" on public.atrito_v2_edition_articles for select using(exists(select 1 from public.atrito_v2_editions e where e.id=edition_id and e.user_id=auth.uid()));
drop policy if exists "v2 culture owner" on public.atrito_v2_cultural_events;
create policy "v2 culture owner" on public.atrito_v2_cultural_events for select using(auth.uid()=user_id);
drop policy if exists "v2 personal owner" on public.atrito_v2_personal_events;
create policy "v2 personal owner" on public.atrito_v2_personal_events for all using(auth.uid()=user_id) with check(auth.uid()=user_id);
drop policy if exists "v2 reads owner" on public.atrito_v2_article_reads;
create policy "v2 reads owner" on public.atrito_v2_article_reads for all using(auth.uid()=user_id) with check(auth.uid()=user_id);
drop policy if exists "v2 dashboard owner" on public.atrito_v2_dashboard_snapshots;
create policy "v2 dashboard owner" on public.atrito_v2_dashboard_snapshots for select using(auth.uid()=user_id);
drop policy if exists "v2 saved owner" on public.atrito_v2_saved_articles;
create policy "v2 saved owner" on public.atrito_v2_saved_articles for all using(auth.uid()=user_id) with check(auth.uid()=user_id);
drop policy if exists "v2 feedback owner" on public.atrito_v2_article_feedback;
create policy "v2 feedback owner" on public.atrito_v2_article_feedback for all using(auth.uid()=user_id) with check(auth.uid()=user_id);
drop policy if exists "v2 workflow owner" on public.atrito_v2_workflow_runs;
create policy "v2 workflow owner" on public.atrito_v2_workflow_runs for select using(auth.uid()=user_id);
grant select on public.atrito_v2_profiles,public.atrito_v2_preferences,public.atrito_v2_editions,public.atrito_v2_articles,public.atrito_v2_edition_articles,public.atrito_v2_cultural_events,public.atrito_v2_personal_events,public.atrito_v2_article_reads,public.atrito_v2_dashboard_snapshots,public.atrito_v2_saved_articles,public.atrito_v2_article_feedback,public.atrito_v2_workflow_runs to authenticated;
grant insert,update,delete on public.atrito_v2_preferences to authenticated;
grant insert,update,delete on public.atrito_v2_article_reads to authenticated;
grant insert,delete on public.atrito_v2_saved_articles to authenticated;
grant insert,update,delete on public.atrito_v2_article_feedback to authenticated;
create or replace function public.atrito_v2_begin_workflow(p_user_id uuid,p_issue_date date) returns boolean
language plpgsql security definer set search_path=public,pg_temp as $$
declare v_status text;v_started timestamptz;
begin
 perform pg_advisory_xact_lock(hashtextextended(p_user_id::text || ':' || p_issue_date::text,0));
 select status into v_status from public.atrito_v2_editions where user_id=p_user_id and issue_date=p_issue_date;
 if v_status='published' then return false; end if;
 select status,started_at into v_status,v_started from public.atrito_v2_workflow_runs where user_id=p_user_id and issue_date=p_issue_date;
 if v_status='running' and v_started>now()-interval '20 minutes' then return false; end if;
 insert into public.atrito_v2_workflow_runs(user_id,issue_date,status,current_step,attempts,started_at,finished_at,error_message)
 values(p_user_id,p_issue_date,'running','collecting',1,now(),null,null)
 on conflict(user_id,issue_date) do update set status='running',current_step='collecting',
 attempts=atrito_v2_workflow_runs.attempts+1,started_at=now(),finished_at=null,error_message=null;
 return true;
end $$;
revoke all on function public.atrito_v2_begin_workflow(uuid,date) from public,anon,authenticated;
grant execute on function public.atrito_v2_begin_workflow(uuid,date) to service_role;

create or replace function public.atrito_v2_publish_edition(p_user_id uuid,p_issue_date date,p_intro text,p_section_editorials jsonb,p_articles jsonb,p_events jsonb,p_evidence jsonb) returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare v_edition uuid;v_status text;v_article uuid;v_item jsonb;v_event jsonb;v_position integer:=0;
begin
 perform pg_advisory_xact_lock(hashtextextended(p_user_id::text || ':' || p_issue_date::text, 0));
 if jsonb_array_length(coalesce(p_articles,'[]'::jsonb))=0 then raise exception 'Cannot publish an empty edition'; end if;
 select id,status into v_edition,v_status from public.atrito_v2_editions where user_id=p_user_id and issue_date=p_issue_date;
 if v_status='published' then return v_edition; end if;
 insert into public.atrito_v2_editions(user_id,issue_date,intro,section_editorials,status,source_basis)
 values(p_user_id,p_issue_date,p_intro,coalesce(p_section_editorials,'{}'::jsonb),'generating',coalesce(p_evidence,'[]'::jsonb))
 on conflict(user_id,issue_date) do update set intro=excluded.intro,section_editorials=excluded.section_editorials,status='generating',source_basis=excluded.source_basis,updated_at=now()
 returning id into v_edition;
 delete from public.atrito_v2_edition_articles where edition_id=v_edition;
 delete from public.atrito_v2_cultural_events where edition_id=v_edition;
 for v_item in select value from jsonb_array_elements(p_articles) loop
  insert into public.atrito_v2_articles(user_id,canonical_url,title,original_title,source_name,published_at,region,kind,summary,why_relevant)
  values(p_user_id,v_item->>'url',v_item->>'title',nullif(v_item->>'original_title',''),v_item->>'source_name',(v_item->>'published_at')::timestamptz,v_item->>'region',v_item->>'kind',v_item->>'summary',coalesce(v_item->>'why_relevant',''))
  on conflict(user_id,canonical_url) do update set title=excluded.title,original_title=excluded.original_title,source_name=excluded.source_name,published_at=excluded.published_at,region=excluded.region,kind=excluded.kind,summary=excluded.summary,why_relevant=excluded.why_relevant,updated_at=now()
  returning id into v_article;
  insert into public.atrito_v2_edition_articles(edition_id,article_id,section_key,position) values(v_edition,v_article,v_item->>'section_key',v_position);
  v_position:=v_position+1;
 end loop;
 for v_event in select value from jsonb_array_elements(coalesce(p_events,'[]'::jsonb)) loop
  insert into public.atrito_v2_cultural_events(user_id,edition_id,title,starts_on,ends_on,starts_at,venue,address,category,price_text,description,url,source_name,confidence)
  values(p_user_id,v_edition,v_event->>'title',(v_event->>'starts_on')::date,nullif(v_event->>'ends_on','')::date,nullif(v_event->>'starts_at','')::time,v_event->>'venue',nullif(v_event->>'address',''),coalesce(v_event->>'category','Cultura'),nullif(v_event->>'price_text',''),coalesce(v_event->>'description',''),v_event->>'url',v_event->>'source_name',v_event->>'confidence');
 end loop;
 update public.atrito_v2_editions set status='published',published_at=now(),updated_at=now() where id=v_edition;
 return v_edition;
end $$;
revoke all on function public.atrito_v2_publish_edition(uuid,date,text,jsonb,jsonb,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.atrito_v2_publish_edition(uuid,date,text,jsonb,jsonb,jsonb,jsonb) to service_role;
