-- Os dados de acesso só são usados pela função de autenticação no servidor.
create table public.reader_accounts (
  username text primary key check (username ~ '^[a-z0-9][a-z0-9._]{1,28}[a-z0-9]$'),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  salt text not null default encode(extensions.gen_random_bytes(20), 'hex'),
  recovery_hash text not null check (length(recovery_hash) = 64),
  recovery_lock uuid,
  locked_at timestamptz,
  confirmed_at timestamptz not null default now()
);
alter table public.reader_accounts enable row level security;
revoke all on public.reader_accounts from public, anon, authenticated;
grant select, insert, update, delete on public.reader_accounts to service_role;

create table private.access_attempts (
  bucket text primary key,
  attempts integer not null,
  expires_at timestamptz not null
);
alter table private.access_attempts enable row level security;
create index access_expiry on private.access_attempts(expires_at);

create function public.allow_access(bucket_name text, max_attempts integer)
returns boolean language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  delete from private.access_attempts where expires_at <= now();
  insert into private.access_attempts as a (bucket, attempts, expires_at)
    values (bucket_name, 1, now() + interval '10 minutes')
    on conflict (bucket) do update set attempts = a.attempts + 1
    returning attempts into n;
  return n <= max_attempts;
end;
$$;
revoke all on function public.allow_access(text, integer) from public, anon, authenticated;
grant execute on function public.allow_access(text, integer) to service_role;

create function public.finish_recovery(account_id uuid, lock_id uuid, new_hash text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.reader_accounts set recovery_hash = new_hash, recovery_lock = null, locked_at = null
    where user_id = account_id and recovery_lock = lock_id;
  if not found then raise exception 'Invalid recovery'; end if;
  delete from auth.sessions where user_id = account_id;
end;
$$;
revoke all on function public.finish_recovery(uuid,uuid,text) from public, anon, authenticated;
grant execute on function public.finish_recovery(uuid,uuid,text) to service_role;

create or replace function private.confirmed_reader() returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.reader_accounts a join auth.sessions s on s.user_id = a.user_id
    where a.user_id = (select auth.uid()) and s.id = ((select auth.jwt())->>'session_id')::uuid
  )
$$;
revoke all on function private.confirmed_reader() from public, anon;
grant execute on function private.confirmed_reader() to authenticated;
