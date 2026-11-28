alter table public.editions
  add column if not exists is_public boolean not null default false;

create index if not exists editions_public_issue_date_idx
  on public.editions(is_public, status, issue_date desc);
