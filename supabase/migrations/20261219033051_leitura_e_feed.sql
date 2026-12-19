create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create function private.confirmed_reader() returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from auth.users
    where id = (select auth.uid()) and email_confirmed_at is not null
      and not is_anonymous and deleted_at is null
  )
$$;
revoke all on function private.confirmed_reader() from public, anon;
grant execute on function private.confirmed_reader() to authenticated;

create table public.read_chapters (
  owner_id uuid not null references auth.users(id) on delete cascade,
  plan_year smallint not null check (plan_year between 1 and 9999),
  chapter smallint not null check (chapter between 1 and 1189),
  primary key (owner_id, plan_year, chapter)
);
alter table public.read_chapters enable row level security;
revoke all on public.read_chapters from public, anon, authenticated;
grant select, insert, delete on public.read_chapters to authenticated;
create policy own_progress on public.read_chapters for all to authenticated
  using (owner_id = (select auth.uid()) and (select private.confirmed_reader()))
  with check (owner_id = (select auth.uid()) and (select private.confirmed_reader()));

create function public.year_progress(plan integer) returns smallint[]
language sql stable security invoker set search_path = ''
as $$
  select array(select chapter from public.read_chapters
    where owner_id = (select auth.uid()) and plan_year = plan order by chapter)
$$;
revoke all on function public.year_progress(integer) from public, anon;
grant execute on function public.year_progress(integer) to authenticated;

create table public.reflections (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  author text not null check (char_length(btrim(author)) between 2 and 40 and author !~ '[@[:cntrl:]]'),
  passage text not null check (char_length(btrim(passage)) between 1 and 120),
  body text not null check (char_length(btrim(body)) between 1 and 1200 and body ~ '[^[:space:]]'),
  created_at timestamptz not null default now()
);
create index reflections_recent on public.reflections (created_at desc, id desc);
create index reflections_owner on public.reflections (owner_id);
alter table public.reflections enable row level security;
revoke all on public.reflections from public, anon, authenticated;
grant select, delete, insert (owner_id, author, passage, body) on public.reflections to authenticated;
create policy read_feed on public.reflections for select to authenticated
  using ((select private.confirmed_reader()));
create policy share_own on public.reflections for insert to authenticated
  with check (owner_id = (select auth.uid()) and (select private.confirmed_reader()));
create policy remove_own on public.reflections for delete to authenticated
  using (owner_id = (select auth.uid()) and (select private.confirmed_reader()));
