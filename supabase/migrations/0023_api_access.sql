-- Migration: 0023_api_access
-- Roadmap Phase 7a (integrations foundation): what outside apps need to call
-- Resigna's API (/api/v1) as a signed-in person.
--
--   api_tokens
--     Personal access tokens (Settings → Integrations) and plugin tokens (the
--     FigJam plugin's sign-in). Only a SHA-256 hash is stored; the token itself
--     is shown once. Scopes are read, or read and write. Revocable, optional
--     expiry. Owners see their own rows; nobody else can.
--
--   api_device_codes
--     Plugin sign-in (decision P7-2). The plugin asks for a code, shows a short
--     user code, and opens Resigna; the person approves while signed in; the
--     plugin swaps its secret device code for a token once. No policies: only
--     the functions below touch it.
--
--   api_rate_limits
--     Requests per token per minute (600). No policies.
--
--   change_feed
--     Every change to studies, participants, quotes, observations, themes,
--     insights, their links and artifacts gets a sequence number, so a client
--     can ask "what changed since N" (the FigJam plugin's refresh, 7b/7c).
--     Project members can read their projects' rows.
--
--   api_quotes(project, study, limit, offset)
--     Quotes for the API, with the consent rule in the database: no quote
--     whose participant withdrew consent, none from a sensitive source, none
--     that was dismissed. Participants appear by code. Runs as the caller, so
--     RLS still decides which projects they can see.
--
--   api_move_observation(...) and api_create_draft_observation(...)
--     The plugin's writes, each in one transaction, as the caller (RLS).
--
-- Every API call runs as the person through RLS: the API route checks a token
-- with api_authenticate() and then calls the database with a short-lived JWT
-- for that person, so the API can never see more than the app does.

-- 1. Tokens -------------------------------------------------------------------

create table if not exists api_tokens (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users(id) on delete cascade,
  name          text not null check (char_length(name) between 1 and 100),
  kind          text not null default 'personal' check (kind in ('personal', 'plugin')),
  token_prefix  text not null check (char_length(token_prefix) between 4 and 16),
  token_hash    text not null unique check (char_length(token_hash) = 64),
  scopes        text[] not null default array['read']::text[] check (
                  cardinality(scopes) between 1 and 2
                  and scopes <@ array['read', 'write']::text[]
                  and 'read' = any(scopes)
                ),
  expires_at    timestamptz,
  last_used_at  timestamptz,
  revoked_at    timestamptz,
  created_at    timestamptz not null default now(),
  check (expires_at is null or expires_at > created_at)
);

create index if not exists api_tokens_user_id_idx on api_tokens (user_id, created_at desc);

alter table api_tokens enable row level security;

-- Read only: tokens are made and revoked through the functions below, so a
-- hash or a scope can never be written from the browser.
create policy "owner_reads_tokens" on api_tokens for select to authenticated
  using (user_id = (select auth.uid()));

-- SHA-256 hex of a token. Plain Postgres (11+), no extension needed.
create or replace function api_token_hash(p_token text)
returns text
language sql
immutable
set search_path = ''
as $$
  select encode(pg_catalog.sha256(convert_to(p_token, 'UTF8')), 'hex');
$$;

revoke all on function api_token_hash(text) from public, anon, authenticated;

-- A fresh token: "rsg_" and 64 hex characters from two random UUIDs (244
-- random bits).
create or replace function api_new_token_secret()
returns text
language sql
volatile
set search_path = ''
as $$
  select 'rsg_' || replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
$$;

revoke all on function api_new_token_secret() from public, anon, authenticated;

-- Makes a token for the caller and returns it once. At most 25 live tokens.
create or replace function api_create_token(
  p_name text,
  p_scopes text[],
  p_expires_in_days integer default null
)
returns table (id uuid, token text, token_prefix text)
language plpgsql
volatile
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_user   uuid := (select auth.uid());
  v_token  text := public.api_new_token_secret();
  v_id     uuid;
begin
  if v_user is null then
    raise exception 'sign in to create a token' using errcode = '42501';
  end if;
  if p_expires_in_days is not null and p_expires_in_days not between 1 and 366 then
    raise exception 'a token expires in 1 to 366 days, or never' using errcode = 'check_violation';
  end if;
  if (select count(*) from public.api_tokens t
      where t.user_id = v_user and t.revoked_at is null
        and (t.expires_at is null or t.expires_at > now())) >= 25 then
    raise exception 'you have 25 live tokens; revoke one first' using errcode = 'check_violation';
  end if;

  insert into public.api_tokens (user_id, name, kind, token_prefix, token_hash, scopes, expires_at)
  values (
    v_user, btrim(p_name), 'personal', left(v_token, 10), public.api_token_hash(v_token),
    coalesce(p_scopes, array['read']::text[]),
    case when p_expires_in_days is null then null
         else now() + make_interval(days => p_expires_in_days) end
  )
  returning api_tokens.id into v_id;

  return query select v_id, v_token, left(v_token, 10);
end;
$$;

revoke all on function api_create_token(text, text[], integer) from public, anon;
grant execute on function api_create_token(text, text[], integer) to authenticated;

-- Revokes one of the caller's tokens. Revoked stays revoked.
create or replace function api_revoke_token(p_id uuid)
returns boolean
language sql
volatile
security definer
set search_path = ''
as $$
  with done as (
    update public.api_tokens t set revoked_at = now()
    where t.id = p_id and t.user_id = (select auth.uid()) and t.revoked_at is null
    returning 1
  )
  select exists (select 1 from done);
$$;

revoke all on function api_revoke_token(uuid) from public, anon;
grant execute on function api_revoke_token(uuid) to authenticated;

-- 2. Rate limits and authentication -------------------------------------------

create table if not exists api_rate_limits (
  token_id       uuid not null references api_tokens(id) on delete cascade,
  window_start   timestamptz not null,
  request_count  integer not null default 0,
  primary key (token_id, window_start)
);

alter table api_rate_limits enable row level security;

-- Checks a token for the API route. Returns no row for an unknown, revoked or
-- expired token. Counts the request against the token's minute; rate_limited
-- is true past 600 requests a minute. Granted to anon: the route calls it
-- before it knows who the caller is. Guessing a token means guessing 244
-- random bits, and only the hash is compared.
create or replace function api_authenticate(p_token text)
returns table (user_id uuid, token_id uuid, scopes text[], rate_limited boolean)
language plpgsql
volatile
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_tok    public.api_tokens%rowtype;
  v_count  integer;
  v_window timestamptz := date_trunc('minute', now());
begin
  if p_token is null or p_token !~ '^rsg_[0-9a-f]{64}$' then
    return;
  end if;

  select t.* into v_tok
  from public.api_tokens t
  where t.token_hash = public.api_token_hash(p_token)
    and t.revoked_at is null
    and (t.expires_at is null or t.expires_at > now());
  if v_tok.id is null then
    return;
  end if;

  insert into public.api_rate_limits as r (token_id, window_start, request_count)
  values (v_tok.id, v_window, 1)
  on conflict (token_id, window_start)
    do update set request_count = r.request_count + 1
  returning r.request_count into v_count;

  -- Old windows are only clutter; clear this token's once a minute.
  if v_count = 1 then
    delete from public.api_rate_limits r
    where r.token_id = v_tok.id and r.window_start < v_window;
  end if;

  if v_tok.last_used_at is null or v_tok.last_used_at < now() - interval '1 minute' then
    update public.api_tokens t set last_used_at = now() where t.id = v_tok.id;
  end if;

  return query select v_tok.user_id, v_tok.id, v_tok.scopes, v_count > 600;
end;
$$;

revoke all on function api_authenticate(text) from public;
grant execute on function api_authenticate(text) to anon, authenticated;

-- 3. Plugin sign-in (device code) ---------------------------------------------

create table if not exists api_device_codes (
  id                uuid primary key default gen_random_uuid(),
  device_code_hash  text not null unique check (char_length(device_code_hash) = 64),
  user_code         text not null unique check (user_code ~ '^[BCDFGHJKLMNPQRSTVWXZ]{4}-[BCDFGHJKLMNPQRSTVWXZ]{4}$'),
  client_name       text not null check (char_length(client_name) between 1 and 60),
  scopes            text[] not null default array['read', 'write']::text[] check (
                      scopes <@ array['read', 'write']::text[] and 'read' = any(scopes)
                    ),
  user_id           uuid references auth.users(id) on delete cascade,
  approved_at       timestamptz,
  denied_at         timestamptz,
  token_id          uuid references api_tokens(id) on delete set null,
  consumed_at       timestamptz,
  last_polled_at    timestamptz,
  expires_at        timestamptz not null default now() + interval '10 minutes',
  created_at        timestamptz not null default now(),
  check (approved_at is null or denied_at is null),
  check ((approved_at is null and denied_at is null) or user_id is not null)
);

create index if not exists api_device_codes_expires_at_idx on api_device_codes (expires_at);
create index if not exists api_device_codes_user_id_idx on api_device_codes (user_id);
create index if not exists api_device_codes_token_id_idx on api_device_codes (token_id);

alter table api_device_codes enable row level security;

-- Starts a sign-in. Returns the secret device code (kept by the plugin) and
-- the short user code (shown to the person). Codes live 10 minutes.
create or replace function api_device_start(p_client_name text)
returns table (device_code text, user_code text, expires_at timestamptz)
language plpgsql
volatile
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_alphabet constant text := 'BCDFGHJKLMNPQRSTVWXZ';
  v_device   text := 'rsd_' || replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  v_bytes    bytea;
  v_code     text;
  v_expires  timestamptz;
  v_try      integer := 0;
begin
  if p_client_name is null or char_length(btrim(p_client_name)) not between 1 and 60 then
    raise exception 'name the app that is signing in' using errcode = 'check_violation';
  end if;

  delete from public.api_device_codes d where d.expires_at < now() - interval '1 day';

  loop
    v_try := v_try + 1;
    v_bytes := uuid_send(gen_random_uuid());
    v_code := '';
    for i in 0..7 loop
      v_code := v_code || substr(v_alphabet, (get_byte(v_bytes, i) % 20) + 1, 1);
      if i = 3 then v_code := v_code || '-'; end if;
    end loop;
    begin
      insert into public.api_device_codes (device_code_hash, user_code, client_name)
      values (public.api_token_hash(v_device), v_code, btrim(p_client_name))
      returning api_device_codes.expires_at into v_expires;
      exit;
    exception when unique_violation then
      if v_try >= 5 then raise; end if;
    end;
  end loop;

  return query select v_device, v_code, v_expires;
end;
$$;

revoke all on function api_device_start(text) from public;
grant execute on function api_device_start(text) to anon, authenticated;

-- What the approval page shows for a user code: the app's name, the access it
-- asks for, and where the request stands.
create or replace function api_device_lookup(p_user_code text)
returns table (client_name text, scopes text[], status text, expires_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select d.client_name, d.scopes,
    case
      when d.consumed_at is not null then 'used'
      when d.approved_at is not null then 'approved'
      when d.denied_at is not null then 'denied'
      when d.expires_at <= now() then 'expired'
      else 'pending'
    end,
    d.expires_at
  from public.api_device_codes d
  where (select auth.uid()) is not null
    and d.user_code = upper(btrim(p_user_code));
$$;

revoke all on function api_device_lookup(text) from public, anon;
grant execute on function api_device_lookup(text) to authenticated;

-- The signed-in person approves or denies a pending sign-in.
create or replace function api_device_decide(p_user_code text, p_approve boolean)
returns boolean
language sql
volatile
security definer
set search_path = ''
as $$
  with done as (
    update public.api_device_codes d
    set user_id = (select auth.uid()),
        approved_at = case when p_approve then now() end,
        denied_at = case when p_approve then null else now() end
    where d.user_code = upper(btrim(p_user_code))
      and (select auth.uid()) is not null
      and d.approved_at is null and d.denied_at is null
      and d.expires_at > now()
    returning 1
  )
  select exists (select 1 from done);
$$;

revoke all on function api_device_decide(text, boolean) from public, anon;
grant execute on function api_device_decide(text, boolean) to authenticated;

-- The plugin polls with its device code. Status is one of:
--   authorization_pending, slow_down (polled within 2 seconds), access_denied,
--   expired_token, or ok with the token (returned once; the code is then used).
create or replace function api_device_exchange(p_device_code text)
returns table (status text, token text, scopes text[])
language plpgsql
volatile
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_dev    public.api_device_codes%rowtype;
  v_token  text;
  v_id     uuid;
begin
  if p_device_code is null or p_device_code !~ '^rsd_[0-9a-f]{64}$' then
    return query select 'expired_token'::text, null::text, null::text[];
    return;
  end if;

  select d.* into v_dev from public.api_device_codes d
  where d.device_code_hash = public.api_token_hash(p_device_code)
  for update;

  if v_dev.id is null or v_dev.consumed_at is not null then
    return query select 'expired_token'::text, null::text, null::text[];
    return;
  end if;
  if v_dev.denied_at is not null then
    return query select 'access_denied'::text, null::text, null::text[];
    return;
  end if;
  if v_dev.approved_at is null then
    if v_dev.expires_at <= now() then
      return query select 'expired_token'::text, null::text, null::text[];
      return;
    end if;
    if v_dev.last_polled_at is not null and v_dev.last_polled_at > now() - interval '2 seconds' then
      update public.api_device_codes d set last_polled_at = now() where d.id = v_dev.id;
      return query select 'slow_down'::text, null::text, null::text[];
      return;
    end if;
    update public.api_device_codes d set last_polled_at = now() where d.id = v_dev.id;
    return query select 'authorization_pending'::text, null::text, null::text[];
    return;
  end if;

  -- Approved: an approval is good for 10 minutes after it was given.
  if v_dev.approved_at < now() - interval '10 minutes' then
    return query select 'expired_token'::text, null::text, null::text[];
    return;
  end if;

  v_token := public.api_new_token_secret();
  insert into public.api_tokens (user_id, name, kind, token_prefix, token_hash, scopes)
  values (v_dev.user_id, v_dev.client_name, 'plugin', left(v_token, 10),
          public.api_token_hash(v_token), v_dev.scopes)
  returning api_tokens.id into v_id;

  update public.api_device_codes d set consumed_at = now(), token_id = v_id where d.id = v_dev.id;

  return query select 'ok'::text, v_token, v_dev.scopes;
end;
$$;

revoke all on function api_device_exchange(text) from public;
grant execute on function api_device_exchange(text) to anon, authenticated;

-- 4. Change feed --------------------------------------------------------------

create table if not exists change_feed (
  seq          bigint generated always as identity primary key,
  project_id   uuid not null,
  entity       text not null check (entity in (
                 'study', 'participant', 'quote', 'observation', 'theme', 'theme_observation',
                 'insight', 'insight_theme', 'evidence_link', 'artifact'
               )),
  entity_id    uuid not null,
  related_id   uuid,
  op           text not null check (op in ('insert', 'update', 'delete')),
  changed_by   uuid,
  changed_at   timestamptz not null default now()
);

create index if not exists change_feed_project_seq_idx on change_feed (project_id, seq);

alter table change_feed enable row level security;

create policy "project_member_reads_changes" on change_feed for select to authenticated
  using (public.is_project_member(project_id));

-- Records one row per change. Link tables name the item as entity_id and the
-- theme as related_id. Skips rows whose project is being deleted (the cascade
-- removes the project first). Updates that change nothing but updated_at are
-- not recorded.
create or replace function record_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row      jsonb := to_jsonb(coalesce(new, old));
  v_project  uuid := (v_row->>'project_id')::uuid;
  v_entity   text;
  v_id       uuid;
  v_related  uuid;
begin
  if tg_op = 'UPDATE' and (to_jsonb(new) - 'updated_at') = (to_jsonb(old) - 'updated_at') then
    return null;
  end if;
  if not exists (select 1 from public.projects p where p.id = v_project) then
    return null;
  end if;

  case tg_table_name
    when 'theme_observations' then
      v_entity := 'theme_observation';
      v_id := (v_row->>'observation_id')::uuid;
      v_related := (v_row->>'theme_id')::uuid;
    when 'insight_themes' then
      v_entity := 'insight_theme';
      v_id := (v_row->>'insight_id')::uuid;
      v_related := (v_row->>'theme_id')::uuid;
    else
      v_entity := case tg_table_name
        when 'studies' then 'study'
        when 'participants' then 'participant'
        when 'evidence' then 'quote'
        when 'observations' then 'observation'
        when 'themes' then 'theme'
        when 'insights' then 'insight'
        when 'evidence_links' then 'evidence_link'
        when 'artifacts' then 'artifact'
      end;
      v_id := (v_row->>'id')::uuid;
  end case;

  insert into public.change_feed (project_id, entity, entity_id, related_id, op, changed_by)
  values (v_project, v_entity, v_id, v_related, lower(tg_op), (select auth.uid()));
  return null;
end;
$$;

revoke all on function record_change() from public, anon, authenticated;

do $$
declare
  t text;
begin
  foreach t in array array[
    'studies', 'participants', 'evidence', 'observations', 'themes', 'theme_observations',
    'insights', 'insight_themes', 'evidence_links', 'artifacts'
  ] loop
    execute format(
      'create trigger %I after insert or update or delete on public.%I '
      'for each row execute function public.record_change()',
      t || '_change_feed', t
    );
  end loop;
end $$;

-- A deleted project's feed goes with it. Runs after the cascade (trigger names
-- sort after the RI triggers), which the feed trigger above skips.
create or replace function clear_project_changes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.change_feed c where c.project_id = old.id;
  return null;
end;
$$;

revoke all on function clear_project_changes() from public, anon, authenticated;

create trigger zz_projects_clear_changes
  after delete on projects
  for each row execute function clear_project_changes();

-- 5. Consent-safe quotes ------------------------------------------------------

create or replace function api_quotes(
  p_project_id uuid,
  p_study_id uuid default null,
  p_limit integer default 200,
  p_offset integer default 0
)
returns table (
  id uuid,
  content text,
  evidence_type text,
  participant text,
  source_id uuid,
  source_title text,
  study_id uuid,
  start_ms integer,
  validation_status text,
  created_at timestamptz
)
language sql
stable
security invoker
set search_path = ''
as $$
  select e.id, e.content, e.evidence_type, p.label, rs.id, rs.title, rs.study_id,
         e.start_ms, e.validation_status, e.created_at
  from public.evidence e
  join public.research_sources rs on rs.id = e.source_id and rs.project_id = e.project_id
  left join public.participants p
    on p.id = coalesce(e.participant_id, rs.participant_id) and p.project_id = e.project_id
  where e.project_id = p_project_id
    and (p_study_id is null or rs.study_id = p_study_id)
    and e.validation_status <> 'rejected'
    and not rs.is_sensitive
    and (p.id is null or p.consent_status <> 'withdrawn')
  order by e.created_at, e.id
  limit least(greatest(coalesce(p_limit, 200), 1), 500)
  offset greatest(coalesce(p_offset, 0), 0);
$$;

revoke all on function api_quotes(uuid, uuid, integer, integer) from public, anon;
grant execute on function api_quotes(uuid, uuid, integer, integer) to authenticated;

-- 6. Plugin writes ------------------------------------------------------------

-- Moves an observation into a theme (P7-5). With p_keep_existing it is added
-- to the theme and stays where it was (Alt-drag); otherwise it leaves
-- p_from_theme_id. Runs as the caller, so RLS checks both themes. Returns
-- false when nothing changed.
create or replace function api_move_observation(
  p_project_id uuid,
  p_observation_id uuid,
  p_to_theme_id uuid,
  p_from_theme_id uuid default null,
  p_keep_existing boolean default false
)
returns boolean
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  v_changed boolean := false;
  v_rows    integer;
begin
  if not exists (select 1 from public.observations o
                 where o.id = p_observation_id and o.project_id = p_project_id) then
    raise exception 'observation not found' using errcode = 'no_data_found';
  end if;
  if not exists (select 1 from public.themes t
                 where t.id = p_to_theme_id and t.project_id = p_project_id
                   and t.validation_status <> 'rejected') then
    raise exception 'theme not found' using errcode = 'no_data_found';
  end if;

  if not p_keep_existing and p_from_theme_id is not null and p_from_theme_id <> p_to_theme_id then
    delete from public.theme_observations tob
    where tob.theme_id = p_from_theme_id and tob.observation_id = p_observation_id
      and tob.project_id = p_project_id;
    get diagnostics v_rows = row_count;
    v_changed := v_rows > 0;
  end if;

  insert into public.theme_observations (theme_id, observation_id, project_id, position, created_by)
  values (
    p_to_theme_id, p_observation_id, p_project_id,
    coalesce((select max(tob.position) + 1 from public.theme_observations tob
              where tob.theme_id = p_to_theme_id), 0),
    (select auth.uid())
  )
  on conflict (theme_id, observation_id) do update
    set validation_status = 'accepted',
        reviewed_by = (select auth.uid()),
        reviewed_at = now()
    where theme_observations.validation_status <> 'accepted';
  get diagnostics v_rows = row_count;

  return v_changed or v_rows > 0;
end;
$$;

revoke all on function api_move_observation(uuid, uuid, uuid, uuid, boolean) from public, anon;
grant execute on function api_move_observation(uuid, uuid, uuid, uuid, boolean) to authenticated;

-- A draft observation from an outside tool (a new FigJam sticky, P7-7): the
-- researcher reviews it in Resigna. Optionally placed in a theme as a draft
-- grouping too.
create or replace function api_create_draft_observation(
  p_project_id uuid,
  p_content text,
  p_study_id uuid default null,
  p_theme_id uuid default null
)
returns uuid
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
begin
  insert into public.observations (project_id, study_id, content, origin, validation_status, created_by)
  values (p_project_id, p_study_id, btrim(p_content), 'import', 'draft', (select auth.uid()))
  returning id into v_id;

  if p_theme_id is not null then
    insert into public.theme_observations
      (theme_id, observation_id, project_id, origin, validation_status, created_by)
    values (p_theme_id, v_id, p_project_id, 'import', 'draft', (select auth.uid()));
  end if;

  return v_id;
end;
$$;

revoke all on function api_create_draft_observation(uuid, text, uuid, uuid) from public, anon;
grant execute on function api_create_draft_observation(uuid, text, uuid, uuid) to authenticated;
