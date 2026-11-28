-- Create the private profile row at sign-up and scope source configuration to its owner.

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id) values (new.id)
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

alter table public.sources
  add column if not exists user_id uuid references public.profiles(id) on delete cascade;

drop policy if exists "sources authenticated read" on public.sources;
create policy "sources owner read" on public.sources
  for select to authenticated using (user_id = auth.uid());
create policy "sources owner insert" on public.sources
  for insert to authenticated with check (user_id = auth.uid());
create policy "sources owner update" on public.sources
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create index if not exists sources_owner_enabled_idx
  on public.sources(user_id, enabled);
