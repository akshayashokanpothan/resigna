-- Migration: 0059_agent_runs
-- Roadmap Phase 10a. R-Agent "runs": a goal ("Prepare findings") worked through
-- step by step in the background, stopping for a person before anything
-- becomes knowledge.
--
--   agent_runs         One run: its study, who started it, its state, its
--                      spending limit and the findings page it made.
--   agent_run_steps    The plan and where the run is in it.
--   agent_run_events   What it did and why. Append-only.
--   ai_runs.agent_run_id
--                      Which AI calls belong to a run (its spend, and which
--                      suggestions it made).
--   agent_run_claim()  Hands the next piece of work to one worker at a time.
--
-- A run works as the person who started it: the worker calls the database with
-- a short-lived token for that person, so row-level security decides what it
-- can read, as in the app. That token also carries `resigna_actor = 'agent'`.
-- The guards in part 4 refuse, for that actor, to accept research, publish,
-- share, or touch projects, sources, participants or people. So "nothing
-- becomes knowledge without you" holds in the database, not only in the code.

-- 1. Tables ----------------------------------------------------------------------

create table if not exists public.agent_runs (
  id                uuid primary key default gen_random_uuid(),
  project_id        uuid not null references public.projects(id) on delete cascade,
  study_id          uuid not null,
  goal              text not null check (goal in ('prepare_findings')),
  status            text not null default 'working' check (status in (
                      'working', 'waiting', 'paused', 'finished', 'stopped', 'failed'
                    )),
  -- Why it is paused: a person paused it, or it reached its spending limit.
  pause_reason      text check (pause_reason in ('person', 'limit')),
  runner            text not null default 'inline' check (runner in ('inngest', 'inline')),
  spend_limit_usd   numeric(10, 2) not null default 0.60 check (spend_limit_usd between 0 and 100),
  findings_page_id  uuid,
  -- Numbers and self-check results for the finished screen. Never research text.
  summary           jsonb not null default '{}'::jsonb check (jsonb_typeof(summary) = 'object'),
  error_message     text check (error_message is null or char_length(error_message) <= 1000),
  started_by        uuid references auth.users(id) on delete set null,
  lease_until       timestamptz,
  finished_at       timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (id, project_id),
  foreign key (study_id, project_id) references public.studies(id, project_id) on delete cascade,
  foreign key (findings_page_id, project_id)
    references public.findings_pages(id, project_id) on delete set null (findings_page_id),
  check ((status = 'paused') = (pause_reason is not null)),
  check (status not in ('finished', 'stopped', 'failed') or finished_at is not null)
);

-- One open run per study, so two runs never read the same interviews.
create unique index if not exists agent_runs_one_open_per_study
  on public.agent_runs (study_id) where status in ('working', 'waiting', 'paused');
create index if not exists agent_runs_project_idx on public.agent_runs (project_id, created_at desc);

create table if not exists public.agent_run_steps (
  run_id       uuid not null,
  project_id   uuid not null,
  position     integer not null check (position between 1 and 50),
  kind         text not null check (kind in (
                 'access', 'read', 'themes', 'review_evidence',
                 'insights', 'review_insights', 'findings', 'check'
               )),
  status       text not null default 'todo' check (status in (
                 'todo', 'running', 'waiting', 'done', 'skipped', 'failed'
               )),
  -- Who does it, as shown: an engine name, "Rules" or "You".
  engine       text not null check (char_length(engine) between 1 and 50),
  detail       text check (detail is null or char_length(detail) <= 500),
  -- The step's own notes, e.g. which interviews are still to read (ids only).
  work         jsonb not null default '{}'::jsonb check (jsonb_typeof(work) = 'object'),
  started_at   timestamptz,
  finished_at  timestamptz,
  updated_at   timestamptz not null default now(),
  primary key (run_id, position),
  unique (run_id, kind),
  foreign key (run_id, project_id) references public.agent_runs(id, project_id) on delete cascade
);

create table if not exists public.agent_run_events (
  id          bigint generated always as identity primary key,
  run_id      uuid not null,
  project_id  uuid not null,
  title       text not null check (char_length(title) between 1 and 200),
  detail      text check (detail is null or char_length(detail) <= 1000),
  -- Set when a person did it (a review, a pause); null when R-Agent did.
  user_id     uuid references auth.users(id) on delete set null,
  created_at  timestamptz not null default now(),
  foreign key (run_id, project_id) references public.agent_runs(id, project_id) on delete cascade
);
create index if not exists agent_run_events_run_idx on public.agent_run_events (run_id, id);

alter table public.ai_runs add column if not exists agent_run_id uuid;
alter table public.ai_runs drop constraint if exists ai_runs_agent_run_fk;
alter table public.ai_runs add constraint ai_runs_agent_run_fk
  foreign key (agent_run_id, project_id)
  references public.agent_runs(id, project_id) on delete set null (agent_run_id);
create index if not exists ai_runs_agent_run_idx
  on public.ai_runs (agent_run_id) where agent_run_id is not null;

-- 2. Access ----------------------------------------------------------------------
-- Members read. Editors write, but a run can only be started in your own name:
-- the worker acts as started_by, so nobody may set or change it to someone else.

alter table public.agent_runs enable row level security;
create policy "project_member_read" on public.agent_runs for select to authenticated
  using (public.is_project_member(project_id));
create policy "project_editor_insert" on public.agent_runs for insert to authenticated
  with check (public.is_project_editor(project_id) and started_by = (select auth.uid()));
create policy "project_editor_update" on public.agent_runs for update to authenticated
  using (public.is_project_editor(project_id))
  with check (public.is_project_editor(project_id));

select km_enable_project_rls('public.agent_run_steps'::regclass);

alter table public.agent_run_events enable row level security;
create policy "project_member_read" on public.agent_run_events for select to authenticated
  using (public.is_project_member(project_id));
create policy "project_editor_insert" on public.agent_run_events for insert to authenticated
  with check (
    public.is_project_editor(project_id)
    and (user_id is null or user_id = (select auth.uid()))
  );

create or replace function public.protect_agent_run()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.project_id <> old.project_id or new.study_id <> old.study_id or new.goal <> old.goal
     -- Only deleting the account may clear it.
     or (new.started_by is distinct from old.started_by and new.started_by is not null) then
    raise exception 'a run''s project, study, goal and starter cannot change'
      using errcode = 'check_violation';
  end if;
  if old.status in ('finished', 'stopped') and new.status <> old.status then
    raise exception 'a run that has ended stays ended' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger agent_runs_protect
  before update on public.agent_runs
  for each row execute function public.protect_agent_run();

select km_add_updated_at_trigger(t)
from unnest(array['public.agent_runs', 'public.agent_run_steps']::regclass[]) t;
select km_index_foreign_keys(t)
from unnest(array['public.agent_runs', 'public.agent_run_steps', 'public.agent_run_events']::regclass[]) t;

-- 3. One worker at a time ----------------------------------------------------------
-- True when the caller may do the run's next piece of work. The lease runs out
-- by itself, so a worker that died does not block the run for ever.

create or replace function public.agent_run_claim(p_run_id uuid, p_seconds integer default 320)
returns boolean
language sql
security invoker
set search_path = ''
as $$
  with claimed as (
    update public.agent_runs
    set lease_until = now() + make_interval(secs => least(greatest(p_seconds, 1), 900))
    where id = p_run_id and status = 'working'
      and (lease_until is null or lease_until < now())
    returning 1
  )
  select exists (select 1 from claimed);
$$;
revoke all on function public.agent_run_claim(uuid, integer) from public, anon;
grant execute on function public.agent_run_claim(uuid, integer) to authenticated;

-- 4. What the agent may never do -----------------------------------------------------

create or replace function public.is_agent_actor()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(
    nullif(current_setting('request.jwt.claims', true), '')::jsonb->>'resigna_actor' = 'agent',
    false
  );
$$;
grant execute on function public.is_agent_actor() to authenticated;

-- Research the agent writes stays a suggestion: it can't accept, dismiss or
-- change what a person decided, and can only delete its own suggestions.
create or replace function public.agent_only_suggests()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not public.is_agent_actor() then
    return coalesce(new, old);
  end if;
  if tg_op in ('UPDATE', 'DELETE')
     and (old.validation_status <> 'suggested' or old.origin <> 'ai') then
    raise exception 'R-Agent cannot change research a person decided on'
      using errcode = 'insufficient_privilege';
  end if;
  if tg_op in ('INSERT', 'UPDATE')
     and (new.validation_status <> 'suggested' or new.origin <> 'ai') then
    raise exception 'R-Agent can only suggest; a person accepts'
      using errcode = 'insufficient_privilege';
  end if;
  return coalesce(new, old);
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array[
    'evidence', 'observations', 'themes', 'theme_observations', 'insights',
    'evidence_links', 'tag_assignments', 'opportunities'
  ] loop
    execute format(
      'create trigger agent_only_suggests before insert or update or delete on public.%I '
      'for each row execute function public.agent_only_suggests()', t);
  end loop;
end;
$$;

-- It may flag personal data, never confirm or clear a flag.
create or replace function public.agent_only_flags_pii()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if public.is_agent_actor() and (tg_op <> 'INSERT' or new.validation_status <> 'suggested') then
    raise exception 'R-Agent can only flag personal data; a person decides'
      using errcode = 'insufficient_privilege';
  end if;
  return coalesce(new, old);
end;
$$;

create trigger agent_only_flags_pii
  before insert or update or delete on public.pii_flags
  for each row execute function public.agent_only_flags_pii();

-- Everything it has no business writing at all.
create or replace function public.agent_no_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if public.is_agent_actor() then
    raise exception 'R-Agent cannot do this' using errcode = 'insufficient_privilege';
  end if;
  return coalesce(new, old);
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array[
    'projects', 'studies', 'research_sources', 'participants', 'project_briefs',
    'workspace_members', 'project_members', 'project_guest_invites',
    'workspace_ai_settings', 'artifacts', 'decisions', 'insight_tickets',
    'findings_page_shares', 'artifact_shares', 'api_tokens', 'meeting_connections',
    'workspaces', 'workspace_invites', 'study_plans', 'study_sessions', 'source_notes',
    'source_segments', 'source_speakers', 'artifact_versions', 'panel_people'
  ] loop
    execute format(
      'create trigger agent_no_write before insert or update or delete on public.%I '
      'for each row execute function public.agent_no_write()', t);
  end loop;
end;
$$;

-- It may make a draft findings page and add to it, never publish or delete one.
create or replace function public.agent_only_drafts_findings()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if public.is_agent_actor()
     and (tg_op = 'DELETE' or new.status <> 'draft'
          or (tg_op = 'UPDATE' and old.status <> 'draft')) then
    raise exception 'R-Agent can only write a draft findings page'
      using errcode = 'insufficient_privilege';
  end if;
  return coalesce(new, old);
end;
$$;

create trigger agent_only_drafts_findings
  before insert or update or delete on public.findings_pages
  for each row execute function public.agent_only_drafts_findings();
