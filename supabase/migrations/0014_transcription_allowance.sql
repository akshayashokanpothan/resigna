-- 0014: monthly transcription allowance.
--
-- Recordings are transcribed on the user's device, so transcription costs
-- Resigna nothing. The free plan still has a monthly allowance (a reason to
-- upgrade); the paid plan has none. Each finished transcription is recorded in
-- whole minutes against the project's workspace, and the allowance resets on
-- the 1st of each month (UTC).
--
--   transcription_usage           one row per transcribed recording
--   transcription_free_minutes()  the free plan's monthly minutes (one place to change it)
--   transcription_allowance(p)    plan, minutes used this month, limit (null = no limit)
--   record_transcription(p, s)    records a recording, refusing it if it goes over

create table if not exists transcription_usage (
  id            uuid primary key default gen_random_uuid(),
  workspace_id  uuid not null references workspaces(id) on delete cascade,
  project_id    uuid references projects(id) on delete set null,
  user_id       uuid references auth.users(id) on delete set null,
  minutes       integer not null check (minutes between 1 and 1440),
  created_at    timestamptz not null default now()
);

create index if not exists transcription_usage_workspace_month
  on transcription_usage (workspace_id, created_at);

alter table transcription_usage enable row level security;

-- Members can see their workspace's usage; rows are only written by record_transcription().
create policy "transcription_usage_select" on transcription_usage
  for select to authenticated
  using (public.is_workspace_member(workspace_id));

revoke insert, update, delete on transcription_usage from anon, authenticated;

create or replace function transcription_free_minutes()
returns integer
language sql
immutable
set search_path = ''
as $$ select 120 $$;

-- The workspace of a project the caller belongs to; raises otherwise.
create or replace function transcription_workspace(p_project_id uuid)
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_workspace uuid;
begin
  select p.workspace_id into v_workspace from public.projects p where p.id = p_project_id;
  if v_workspace is null or not public.is_workspace_member(v_workspace) then
    raise exception 'project not found' using errcode = 'P0002';
  end if;
  return v_workspace;
end;
$$;

create or replace function transcription_allowance(p_project_id uuid)
returns table (plan text, used_minutes integer, limit_minutes integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_workspace uuid := public.transcription_workspace(p_project_id);
begin
  return query
  select
    coalesce(wp.plan, 'free'),
    coalesce((
      select sum(u.minutes)::integer from public.transcription_usage u
      where u.workspace_id = v_workspace
        and u.created_at >= date_trunc('month', now() at time zone 'utc') at time zone 'utc'
    ), 0),
    case when coalesce(wp.plan, 'free') = 'paid' then null
         else public.transcription_free_minutes() end
  from (select 1) one
  left join public.workspace_plans wp on wp.workspace_id = v_workspace;
end;
$$;

-- Records a finished transcription in whole minutes (rounded up). On the free
-- plan it refuses one that would go over the allowance, with errcode P0001 and
-- the message 'transcription_limit'.
create or replace function record_transcription(p_project_id uuid, p_seconds numeric)
returns table (plan text, used_minutes integer, limit_minutes integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_workspace uuid := public.transcription_workspace(p_project_id);
  v_minutes integer := greatest(1, ceil(coalesce(p_seconds, 0) / 60.0)::integer);
  v_allowance record;
begin
  if p_seconds is null or p_seconds <= 0 or p_seconds > 86400 then
    raise exception 'invalid recording length' using errcode = '22023';
  end if;
  -- One recording at a time per workspace, so two tabs can't both squeeze in.
  perform pg_advisory_xact_lock(hashtext('transcription:' || v_workspace::text));
  select * into v_allowance from public.transcription_allowance(p_project_id);
  if v_allowance.limit_minutes is not null
     and v_allowance.used_minutes + v_minutes > v_allowance.limit_minutes then
    raise exception 'transcription_limit' using errcode = 'P0001';
  end if;
  insert into public.transcription_usage (workspace_id, project_id, user_id, minutes)
  values (v_workspace, p_project_id, (select auth.uid()), v_minutes);
  return query select * from public.transcription_allowance(p_project_id);
end;
$$;

revoke all on function transcription_free_minutes() from public, anon;
revoke all on function transcription_workspace(uuid) from public, anon, authenticated;
revoke all on function transcription_allowance(uuid) from public, anon;
revoke all on function record_transcription(uuid, numeric) from public, anon;
grant execute on function transcription_free_minutes() to authenticated;
grant execute on function transcription_allowance(uuid) to authenticated;
grant execute on function record_transcription(uuid, numeric) to authenticated;
