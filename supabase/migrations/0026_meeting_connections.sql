-- Migration: 0026_meeting_connections
-- Roadmap Phase 7d. Researchers connect Google (Meet), Zoom and Microsoft
-- (Teams) and import meeting transcripts as research sources. An imported
-- source uses the external fields from 0012 (external_provider, external_id),
-- so importing the same meeting again updates it instead of duplicating it.
--
--   meeting_connections
--     One row per person and connected account. The sign-in tokens are kept
--     encrypted in Supabase Vault (token_secret_id), never in this table.
--     Only the owner sees or changes a connection. Optional daily auto-import:
--     new meetings with a transcript (and, if set, a title containing
--     auto_title_filter) go to auto_project_id / auto_study_id.
--
--   meeting_connection_save(...)            the owner saves a new sign-in
--   meeting_connection_tokens(id)           the owner reads its tokens (server routes)
--   meeting_connection_store_tokens(...)    the owner saves refreshed tokens / status
--   meeting_connection_*_admin(...)         the same for the daily job (service role only)

create table if not exists meeting_connections (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null default auth.uid() references auth.users(id) on delete cascade,
  provider           text not null check (provider in ('google', 'zoom', 'microsoft')),
  account_id         text not null check (char_length(account_id) between 1 and 300),
  account_email      text check (account_email is null or char_length(account_email) <= 320),
  account_name       text check (account_name is null or char_length(account_name) <= 200),
  scopes             text[] not null default '{}',
  status             text not null default 'active' check (status in ('active', 'needs_reconnect')),
  last_error         text check (last_error is null or char_length(last_error) <= 500),
  token_secret_id    uuid,
  auto_project_id    uuid references projects(id) on delete set null,
  auto_study_id      uuid references studies(id) on delete set null,
  auto_title_filter  text check (auto_title_filter is null or char_length(auto_title_filter) <= 200),
  last_checked_at    timestamptz,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  unique (user_id, provider, account_id),
  check (auto_study_id is null or auto_project_id is not null)
);

create index if not exists meeting_connections_user_idx on meeting_connections (user_id);
create index if not exists meeting_connections_auto_idx on meeting_connections (auto_project_id)
  where auto_project_id is not null;

alter table meeting_connections enable row level security;

drop policy if exists "owner_reads_meeting_connection" on meeting_connections;
create policy "owner_reads_meeting_connection" on meeting_connections for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "owner_updates_meeting_connection" on meeting_connections;
create policy "owner_updates_meeting_connection" on meeting_connections for update to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and (auto_project_id is null or public.is_project_member(auto_project_id))
  );

drop policy if exists "owner_deletes_meeting_connection" on meeting_connections;
create policy "owner_deletes_meeting_connection" on meeting_connections for delete to authenticated
  using (user_id = (select auth.uid()));

-- New connections only through meeting_connection_save(); people may change only the auto-import settings.
revoke all on meeting_connections from anon, authenticated;
grant select, delete on meeting_connections to authenticated;
grant update (auto_project_id, auto_study_id, auto_title_filter) on meeting_connections to authenticated;

create or replace function meeting_connections_touch()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists meeting_connections_touch on meeting_connections;
create trigger meeting_connections_touch before update on meeting_connections
  for each row execute function meeting_connections_touch();

-- Disconnecting removes the stored tokens too.
create or replace function meeting_connections_drop_secret()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.token_secret_id is not null then
    delete from vault.secrets s where s.id = old.token_secret_id;
  end if;
  return old;
end;
$$;

revoke all on function meeting_connections_drop_secret() from public, anon, authenticated;

drop trigger if exists meeting_connections_drop_secret on meeting_connections;
create trigger meeting_connections_drop_secret after delete on meeting_connections
  for each row execute function meeting_connections_drop_secret();

-- Saves a sign-in for the caller: a new connection, or the same account again
-- (then its tokens are replaced and it is active again). Returns its id.
create or replace function meeting_connection_save(
  p_provider text,
  p_account_id text,
  p_account_email text,
  p_account_name text,
  p_scopes text[],
  p_tokens text
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user   uuid := (select auth.uid());
  v_id     uuid;
  v_secret uuid;
begin
  if v_user is null then
    raise exception 'sign in first' using errcode = 'insufficient_privilege';
  end if;
  if p_tokens is null or p_tokens = '' then
    raise exception 'no tokens' using errcode = 'check_violation';
  end if;

  select c.id, c.token_secret_id into v_id, v_secret
  from public.meeting_connections c
  where c.user_id = v_user and c.provider = p_provider and c.account_id = p_account_id;

  if v_secret is not null then
    perform vault.update_secret(v_secret, p_tokens);
  else
    v_secret := vault.create_secret(p_tokens);
  end if;

  if v_id is null then
    insert into public.meeting_connections
      (user_id, provider, account_id, account_email, account_name, scopes, token_secret_id)
    values (v_user, p_provider, p_account_id, left(p_account_email, 320), left(p_account_name, 200),
            coalesce(p_scopes, '{}'), v_secret)
    returning id into v_id;
  else
    update public.meeting_connections c
    set account_email = left(p_account_email, 320),
        account_name = left(p_account_name, 200),
        scopes = coalesce(p_scopes, '{}'),
        token_secret_id = v_secret,
        status = 'active',
        last_error = null
    where c.id = v_id;
  end if;
  return v_id;
end;
$$;

create or replace function meeting_connection_tokens(p_id uuid)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_tokens text;
begin
  select d.decrypted_secret into v_tokens
  from public.meeting_connections c
  join vault.decrypted_secrets d on d.id = c.token_secret_id
  where c.id = p_id and c.user_id = (select auth.uid());
  if v_tokens is null then
    raise exception 'connection not found' using errcode = 'no_data_found';
  end if;
  return v_tokens;
end;
$$;

-- Saves refreshed tokens (p_tokens), or marks the connection as needing a new sign-in.
create or replace function meeting_connection_store_tokens(
  p_id uuid,
  p_tokens text,
  p_status text default 'active',
  p_error text default null
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_secret uuid;
begin
  select c.token_secret_id into v_secret
  from public.meeting_connections c
  where c.id = p_id and c.user_id = (select auth.uid());
  if not found then
    raise exception 'connection not found' using errcode = 'no_data_found';
  end if;
  if p_tokens is not null and v_secret is not null then
    perform vault.update_secret(v_secret, p_tokens);
  end if;
  update public.meeting_connections c
  set status = p_status, last_error = left(p_error, 500)
  where c.id = p_id;
end;
$$;

-- The daily job (service role) has no signed-in user.
create or replace function meeting_connection_tokens_admin(p_id uuid)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_tokens text;
begin
  select d.decrypted_secret into v_tokens
  from public.meeting_connections c
  join vault.decrypted_secrets d on d.id = c.token_secret_id
  where c.id = p_id;
  if v_tokens is null then
    raise exception 'connection not found' using errcode = 'no_data_found';
  end if;
  return v_tokens;
end;
$$;

create or replace function meeting_connection_store_tokens_admin(
  p_id uuid,
  p_tokens text,
  p_status text default 'active',
  p_error text default null
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_secret uuid;
begin
  select c.token_secret_id into v_secret from public.meeting_connections c where c.id = p_id;
  if not found then
    raise exception 'connection not found' using errcode = 'no_data_found';
  end if;
  if p_tokens is not null and v_secret is not null then
    perform vault.update_secret(v_secret, p_tokens);
  end if;
  update public.meeting_connections c
  set status = p_status, last_error = left(p_error, 500), last_checked_at = now()
  where c.id = p_id;
end;
$$;

revoke all on function meeting_connection_save(text, text, text, text, text[], text) from public, anon;
revoke all on function meeting_connection_tokens(uuid) from public, anon;
revoke all on function meeting_connection_store_tokens(uuid, text, text, text) from public, anon;
revoke all on function meeting_connection_tokens_admin(uuid) from public, anon, authenticated;
revoke all on function meeting_connection_store_tokens_admin(uuid, text, text, text) from public, anon, authenticated;
grant execute on function meeting_connection_save(text, text, text, text, text[], text) to authenticated;
grant execute on function meeting_connection_tokens(uuid) to authenticated;
grant execute on function meeting_connection_store_tokens(uuid, text, text, text) to authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant select, update on public.meeting_connections to service_role;
    grant execute on function public.meeting_connection_tokens_admin(uuid) to service_role;
    grant execute on function public.meeting_connection_store_tokens_admin(uuid, text, text, text) to service_role;
  end if;
end $$;
