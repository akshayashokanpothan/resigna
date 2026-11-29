-- Migration: 0012_structured_research_and_ai_hooks
-- Roadmap Phase 3 (Structured research) and the AI-readiness hooks of the AI
-- Implementation Plan v1.0 (decision AI1, 29 Nov 2026). No AI calls yet.
--
--   1. ai_runs: one row per AI task run; the existing ai_run_id columns get a
--      real foreign key.
--   2. background_jobs: status of every background job (text extraction now,
--      AI tasks and call imports later). The runner is Inngest (AI2).
--   3. workspace_ai_settings: AI on or off per workspace, monthly cap, region.
--   4. AI consent switches on studies (AI6: limited consent and sensitive
--      sources are excluded from AI unless the study turns them on).
--   5. External-source fields on research_sources (AI10).
--   6. source_segments and source_speakers: the exact-offset structure that
--      extraction finds in a source (speaker turns, paragraphs, cues, rows),
--      and which participant each speaker is.
--   7. ai_eligible_evidence(): the one consent and sensitivity filter every
--      AI feature reads evidence through.
--   8. evidence_usage(): everything that uses a piece of evidence
--      (traceability from evidence upward).

-- 1. AI runs ------------------------------------------------------------------
-- Audit trail and cost record of an AI task. Holds which evidence went in,
-- never the raw text (privacy rule "audit trail").

create table if not exists ai_runs (
  id                    uuid primary key default gen_random_uuid(),
  project_id            uuid not null references projects(id) on delete cascade,
  workspace_id          uuid not null references workspaces(id) on delete cascade,
  task                  text not null check (task ~ '^[a-z0-9][a-z0-9-]{0,62}$'),
  task_version          integer not null check (task_version > 0),
  provider              text not null check (char_length(provider) between 1 and 50),
  model                 text not null check (char_length(model) between 1 and 100),
  status                text not null default 'queued' check (status in (
                          'queued', 'running', 'succeeded', 'failed', 'cancelled'
                        )),
  input_evidence_ids    uuid[] not null default '{}',
  input_sha256          text,
  output_summary        jsonb check (output_summary is null or jsonb_typeof(output_summary) = 'object'),
  input_tokens          integer check (input_tokens is null or input_tokens >= 0),
  output_tokens         integer check (output_tokens is null or output_tokens >= 0),
  cache_read_tokens     integer check (cache_read_tokens is null or cache_read_tokens >= 0),
  cache_write_tokens    integer check (cache_write_tokens is null or cache_write_tokens >= 0),
  cost_usd              numeric(12, 6) check (cost_usd is null or cost_usd >= 0),
  error_message         text,
  triggered_by          uuid references auth.users(id) on delete set null,
  started_at            timestamptz,
  finished_at           timestamptz,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  unique (id, project_id),
  check (finished_at is null or started_at is not null),
  check (status not in ('succeeded', 'failed', 'cancelled') or finished_at is not null)
);

-- The run's workspace must be the project's workspace (it is what the monthly
-- cap is counted against).
create or replace function set_ai_run_workspace()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  select p.workspace_id into new.workspace_id
  from public.projects p
  where p.id = new.project_id;
  return new;
end;
$$;

create trigger ai_runs_workspace
  before insert or update of project_id, workspace_id on ai_runs
  for each row execute function set_ai_run_workspace();

-- Existing ai_run_id columns now point at ai_runs, within the same project.
-- Deleting a run keeps what it produced (the column is cleared).
do $$
declare
  t text;
begin
  foreach t in array array[
    'evidence', 'observations', 'themes', 'theme_observations', 'insights',
    'opportunities', 'evidence_links', 'tag_assignments', 'artifact_versions'
  ] loop
    execute format(
      'alter table public.%I add constraint %I foreign key (ai_run_id, project_id) '
      'references public.ai_runs (id, project_id) on delete set null (ai_run_id)',
      t, t || '_ai_run_fk'
    );
    execute format(
      'create index if not exists %I on public.%I (ai_run_id) where ai_run_id is not null',
      t || '_ai_run_id_idx', t
    );
  end loop;
end;
$$;

-- 2. Background jobs ------------------------------------------------------------
-- The runner (Inngest) executes the job; this row is what the app shows and
-- what makes a job idempotent. One active extraction per source at a time.

create table if not exists background_jobs (
  id                uuid primary key default gen_random_uuid(),
  project_id        uuid not null references projects(id) on delete cascade,
  kind              text not null check (kind in ('extract_source', 'ai_task', 'import')),
  source_id         uuid,
  ai_run_id         uuid,
  status            text not null default 'queued' check (status in (
                      'queued', 'running', 'succeeded', 'failed', 'cancelled'
                    )),
  attempts          integer not null default 0 check (attempts >= 0),
  payload           jsonb not null default '{}'::jsonb check (jsonb_typeof(payload) = 'object'),
  result            jsonb check (result is null or jsonb_typeof(result) = 'object'),
  error_message     text,
  runner            text not null default 'inngest' check (runner in ('inngest', 'inline')),
  runner_event_id   text,
  created_by        uuid references auth.users(id) on delete set null,
  started_at        timestamptz,
  finished_at       timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (id, project_id),
  foreign key (source_id, project_id)
    references research_sources(id, project_id) on delete cascade,
  foreign key (ai_run_id, project_id)
    references ai_runs(id, project_id) on delete set null (ai_run_id),
  check (kind <> 'extract_source' or source_id is not null),
  check (status not in ('succeeded', 'failed', 'cancelled') or finished_at is not null)
);

create unique index if not exists background_jobs_one_active_extraction
  on background_jobs (source_id)
  where kind = 'extract_source' and status in ('queued', 'running');

-- 3. Workspace AI settings ------------------------------------------------------
-- AI is off until someone in the workspace turns it on (privacy rule "AI can
-- be off"). The cap is the monthly AI spend allowed (default $5, decision AI7
-- still open). Anyone in the workspace can read; owners and admins change it.

create table if not exists workspace_ai_settings (
  workspace_id        uuid primary key references workspaces(id) on delete cascade,
  ai_enabled          boolean not null default false,
  monthly_cap_usd     numeric(10, 2) not null default 5.00 check (monthly_cap_usd >= 0),
  inference_region    text not null default 'global' check (inference_region in ('global', 'us')),
  enabled_at          timestamptz,
  updated_by          uuid references auth.users(id) on delete set null,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  check (not ai_enabled or enabled_at is not null)
);

create or replace function is_workspace_member(p_workspace_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.workspace_members m
    where m.workspace_id = p_workspace_id
      and m.user_id = (select auth.uid())
  );
$$;

create or replace function is_workspace_admin(p_workspace_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.workspace_members m
    where m.workspace_id = p_workspace_id
      and m.user_id = (select auth.uid())
      and m.role in ('owner', 'admin')
  );
$$;

revoke all on function is_workspace_member(uuid) from public, anon;
revoke all on function is_workspace_admin(uuid) from public, anon;
grant execute on function is_workspace_member(uuid) to authenticated;
grant execute on function is_workspace_admin(uuid) to authenticated;

alter table workspace_ai_settings enable row level security;

create policy "workspace_ai_settings_select" on workspace_ai_settings
  for select to authenticated
  using (public.is_workspace_member(workspace_id));

create policy "workspace_ai_settings_insert" on workspace_ai_settings
  for insert to authenticated
  with check (public.is_workspace_admin(workspace_id));

create policy "workspace_ai_settings_update" on workspace_ai_settings
  for update to authenticated
  using (public.is_workspace_admin(workspace_id))
  with check (public.is_workspace_admin(workspace_id));

-- Spend so far this calendar month (UTC), for the cap check.
create or replace function workspace_ai_spend_this_month(p_workspace_id uuid)
returns numeric
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce(sum(r.cost_usd), 0)
  from public.ai_runs r
  where r.workspace_id = p_workspace_id
    and r.created_at >= date_trunc('month', now() at time zone 'utc') at time zone 'utc';
$$;

revoke all on function workspace_ai_spend_this_month(uuid) from public, anon;
grant execute on function workspace_ai_spend_this_month(uuid) to authenticated;

-- 4. Study AI consent switches (AI6) ---------------------------------------------

alter table studies
  add column if not exists ai_include_limited_consent boolean not null default false,
  add column if not exists ai_include_sensitive_sources boolean not null default false;

-- 5. External-source fields (AI10) -------------------------------------------------
-- Where an imported source came from, so a re-import skips it and the app can
-- link back to the original call, board or ticket.

alter table research_sources
  add column if not exists external_provider text
    check (external_provider is null or external_provider ~ '^[a-z0-9_]{1,40}$'),
  add column if not exists external_id text
    check (external_id is null or char_length(external_id) between 1 and 500),
  add column if not exists imported_at timestamptz;

alter table research_sources
  add constraint research_sources_external_fields
  check (
    (external_provider is null and external_id is null and imported_at is null)
    or (external_provider is not null and external_id is not null and imported_at is not null)
  );

create unique index if not exists research_sources_external_unique
  on research_sources (project_id, external_provider, external_id)
  where external_provider is not null;

-- The extraction steps a source can now go through.
alter table research_sources drop constraint if exists research_sources_input_method_check;
alter table research_sources
  add constraint research_sources_input_method_check
  check (input_method in ('file', 'paste', 'import'));

-- 6. Source structure ----------------------------------------------------------------
-- What extraction found in a source's text, each with exact character offsets
-- (Unicode code points, like evidence). A segment is structure, not evidence:
-- evidence is what a person (or, reviewed, the AI) picks out of it.
-- Rebuilt whenever the source is extracted again.

create table if not exists source_segments (
  id              uuid primary key default gen_random_uuid(),
  project_id      uuid not null references projects(id) on delete cascade,
  source_id       uuid not null,
  ordinal         integer not null check (ordinal >= 0),
  kind            text not null check (kind in ('turn', 'paragraph', 'cue', 'row', 'page')),
  start_offset    integer not null check (start_offset >= 0),
  end_offset      integer not null,
  speaker         text check (speaker is null or char_length(speaker) between 1 and 200),
  start_ms        integer check (start_ms is null or start_ms >= 0),
  end_ms          integer,
  page_number     integer check (page_number is null or page_number > 0),
  fields          jsonb check (fields is null or jsonb_typeof(fields) = 'object'),
  created_at      timestamptz not null default now(),
  unique (id, project_id),
  unique (source_id, ordinal),
  foreign key (source_id, project_id)
    references research_sources(id, project_id) on delete cascade,
  check (end_offset > start_offset),
  check (end_ms is null or (start_ms is not null and end_ms >= start_ms))
);

-- Segments must sit inside the source's text.
create or replace function require_segment_within_source()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  text_length integer;
begin
  select char_length(s.content_text) into text_length
  from public.research_sources s
  where s.id = new.source_id;

  if text_length is null or new.end_offset > text_length then
    raise exception 'segment must lie within the source text'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger source_segments_within_source
  before insert or update on source_segments
  for each row execute function require_segment_within_source();

-- A speaker label found in a source, and who it is. Mapping a speaker to a
-- participant attributes that speaker's evidence to the participant.
create table if not exists source_speakers (
  project_id      uuid not null references projects(id) on delete cascade,
  source_id       uuid not null,
  speaker         text not null check (char_length(speaker) between 1 and 200),
  participant_id  uuid,
  is_researcher   boolean not null default false,
  segment_count   integer not null default 0 check (segment_count >= 0),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  primary key (source_id, speaker),
  foreign key (source_id, project_id)
    references research_sources(id, project_id) on delete cascade,
  foreign key (participant_id, project_id)
    references participants(id, project_id) on delete set null (participant_id),
  check (not (is_researcher and participant_id is not null))
);

-- RLS, triggers, indexes ------------------------------------------------------------

select km_enable_project_rls(t) from unnest(array[
  'ai_runs', 'background_jobs', 'source_segments', 'source_speakers'
]::regclass[]) t;

select km_add_updated_at_trigger(t) from unnest(array[
  'ai_runs', 'background_jobs', 'workspace_ai_settings', 'source_speakers'
]::regclass[]) t;

create index if not exists ai_runs_workspace_month_idx on ai_runs (workspace_id, created_at);
create index if not exists ai_runs_project_idx on ai_runs (project_id, created_at desc);
create index if not exists background_jobs_project_idx on background_jobs (project_id, created_at desc);
create index if not exists source_segments_source_offset_idx on source_segments (source_id, start_offset);

select km_index_foreign_keys(t) from unnest(array[
  'ai_runs', 'background_jobs', 'workspace_ai_settings', 'source_segments', 'source_speakers'
]::regclass[]) t;

-- 7. The AI consent and sensitivity filter ---------------------------------------
-- Every AI feature reads evidence through this function, never the table.
-- Evidence is eligible when:
--   - its participant (the evidence's own, or else its source's) has not
--     withdrawn consent;
--   - a participant with limited consent is included only if the study turned
--     on ai_include_limited_consent (AI6);
--   - its source is not sensitive, unless the study turned on
--     ai_include_sensitive_sources;
--   - its source is ready and the evidence was not rejected.
-- Participants are returned by label only (pseudonyms, never names).
-- Security invoker: RLS still decides which projects the caller can see.

create or replace function ai_eligible_evidence(p_project_id uuid, p_study_id uuid default null)
returns table (
  evidence_id         uuid,
  source_id           uuid,
  study_id            uuid,
  participant_id      uuid,
  participant_label   text,
  evidence_type       text,
  content             text,
  start_offset        integer,
  end_offset          integer,
  speaker             text,
  origin              text,
  validation_status   text
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    e.id, e.source_id, s.study_id, p.id, p.label, e.evidence_type, e.content,
    e.start_offset, e.end_offset, e.speaker, e.origin, e.validation_status
  from public.evidence e
  join public.research_sources s on s.id = e.source_id and s.project_id = e.project_id
  join public.studies st on st.id = s.study_id and st.project_id = s.project_id
  left join public.participants p
    on p.id = coalesce(e.participant_id, s.participant_id) and p.project_id = e.project_id
  where e.project_id = p_project_id
    and (p_study_id is null or s.study_id = p_study_id)
    and s.status = 'ready'
    and e.validation_status <> 'rejected'
    and (not s.is_sensitive or st.ai_include_sensitive_sources)
    and (
      p.id is null
      or p.consent_status in ('granted', 'pending')
      or (p.consent_status = 'limited' and st.ai_include_limited_consent)
    );
$$;

revoke all on function ai_eligible_evidence(uuid, uuid) from public, anon;
grant execute on function ai_eligible_evidence(uuid, uuid) to authenticated;

-- 8. Everything that uses a piece of evidence ----------------------------------------
-- Traceability from evidence upward: each observation, theme, insight,
-- opportunity, decision and artifact version that cites it, with the stance.

create or replace function evidence_usage(p_evidence_id uuid)
returns table (
  target_type   text,
  target_id     uuid,
  label         text,
  stance        text,
  via           text
)
language sql
stable
security invoker
set search_path = ''
as $$
  select 'observation', o.id, o.content, l.stance, 'direct'
  from public.evidence_links l join public.observations o on o.id = l.observation_id
  where l.evidence_id = p_evidence_id
  union all
  select 'theme', t.id, t.name, l.stance, 'direct'
  from public.evidence_links l join public.themes t on t.id = l.theme_id
  where l.evidence_id = p_evidence_id
  union all
  select 'theme', t.id, t.name, l.stance, 'observation'
  from public.evidence_links l
  join public.theme_observations tobs on tobs.observation_id = l.observation_id
  join public.themes t on t.id = tobs.theme_id
  where l.evidence_id = p_evidence_id
  union all
  select 'insight', i.id, i.statement, l.stance, 'direct'
  from public.evidence_links l join public.insights i on i.id = l.insight_id
  where l.evidence_id = p_evidence_id
  union all
  select 'opportunity', op.id, op.title, l.stance, 'direct'
  from public.evidence_links l join public.opportunities op on op.id = l.opportunity_id
  where l.evidence_id = p_evidence_id
  union all
  select 'decision', d.id, d.title, l.stance, 'direct'
  from public.evidence_links l join public.decisions d on d.id = l.decision_id
  where l.evidence_id = p_evidence_id
  union all
  select 'artifact_version', c.version_id, a.title, null, 'citation'
  from public.artifact_citations c
  join public.artifact_versions v on v.id = c.version_id
  join public.artifacts a on a.id = v.artifact_id
  where c.evidence_id = p_evidence_id;
$$;

revoke all on function evidence_usage(uuid) from public, anon;
grant execute on function evidence_usage(uuid) to authenticated;
