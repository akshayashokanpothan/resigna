-- Migration: 0013_ai_suggestions
-- Roadmap Phase 4a (Intelligence and synthesis, first part): the first AI
-- features. AI suggests evidence, observations, tags and personal-data flags;
-- every suggestion cites exact source text and waits for a person to accept,
-- edit or dismiss it.
--
--   1. Pending consent is treated like limited consent: excluded from AI
--      unless the study turns on ai_include_limited_consent.
--   2. ai_eligible_segments(): the consent and sensitivity filter for source
--      text (AI reads a source's segments, not only saved evidence).
--   3. ai_runs.input_segment_ids: which segments a run was sent.
--   4. pii_flags: personal data found in a source (by pattern or AI), for a
--      person to confirm or dismiss. Confirmed spans are masked before any
--      later AI run.
--   5. tags.origin: tags the AI proposed, so unused ones can be cleaned up.
--   6. workspace_plans: free or paid. Free workspaces get Resigna Basic (the
--      rule-based engine, no model, no cost); paid ones get Claude once a key
--      is set on the server. Members can read their plan; only the service
--      role or the SQL editor can change it (billing comes later).

-- 1 + 2. Consent filters -------------------------------------------------------

-- A participant is AI-eligible when they have granted consent, or when their
-- consent is limited or still pending and the study allows it. Withdrawn never.
create or replace function ai_participant_eligible(
  p_consent_status text,
  p_include_limited boolean
)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_consent_status is null
      or p_consent_status = 'granted'
      or (p_consent_status in ('limited', 'pending') and p_include_limited);
$$;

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
    and public.ai_participant_eligible(p.consent_status, st.ai_include_limited_consent);
$$;

-- The segments of one source that AI may read, with their text. A segment is
-- left out when the source isn't ready, is sensitive (unless the study allows
-- it), or when the person speaking (the speaker's participant, else the
-- source's participant) isn't eligible. Researcher turns are kept, marked, so
-- the AI has the questions as context but never quotes them as evidence.
-- Participants are returned by label only.
create or replace function ai_eligible_segments(p_source_id uuid)
returns table (
  segment_id          uuid,
  ordinal             integer,
  kind                text,
  start_offset        integer,
  end_offset          integer,
  start_ms            integer,
  speaker             text,
  is_researcher       boolean,
  participant_id      uuid,
  participant_label   text,
  content             text
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    g.id, g.ordinal, g.kind, g.start_offset, g.end_offset, g.start_ms, g.speaker,
    coalesce(sp.is_researcher, false),
    case when coalesce(sp.is_researcher, false) then null else p.id end,
    case when coalesce(sp.is_researcher, false) then null else p.label end,
    substr(s.content_text, g.start_offset + 1, g.end_offset - g.start_offset)
  from public.source_segments g
  join public.research_sources s on s.id = g.source_id and s.project_id = g.project_id
  join public.studies st on st.id = s.study_id and st.project_id = s.project_id
  left join public.source_speakers sp on sp.source_id = g.source_id and sp.speaker = g.speaker
  left join public.participants p
    on p.id = coalesce(sp.participant_id, s.participant_id) and p.project_id = s.project_id
  where g.source_id = p_source_id
    and s.status = 'ready'
    and (not s.is_sensitive or st.ai_include_sensitive_sources)
    and (
      coalesce(sp.is_researcher, false)
      or public.ai_participant_eligible(p.consent_status, st.ai_include_limited_consent)
    )
  order by g.ordinal;
$$;

revoke all on function ai_eligible_segments(uuid) from public, anon;
grant execute on function ai_eligible_segments(uuid) to authenticated;

-- 3. Segments in the audit trail ---------------------------------------------------

alter table ai_runs
  add column if not exists input_segment_ids uuid[] not null default '{}';

-- 4. Personal-data flags -------------------------------------------------------------
-- A span of a source that looks like personal data (a name, email, phone
-- number, address...). Found by a pattern check (origin 'import' is not used;
-- 'human' for pattern and manual flags) or by AI. Confirmed (accepted) flags
-- are masked before source text is sent to AI again. The source text itself
-- never changes (it is original research).

create table if not exists pii_flags (
  id                  uuid primary key default gen_random_uuid(),
  project_id          uuid not null references projects(id) on delete cascade,
  source_id           uuid not null,
  category            text not null check (category in (
                        'name', 'email', 'phone', 'address', 'organisation', 'id_number',
                        'health', 'other'
                      )),
  content             text not null check (char_length(content) between 1 and 500),
  start_offset        integer not null check (start_offset >= 0),
  end_offset          integer not null,
  detector            text not null default 'ai' check (detector in ('pattern', 'ai', 'person')),
  origin              text not null default 'ai' check (origin in ('human', 'ai')),
  validation_status   text not null default 'suggested' check (validation_status in (
                        'suggested', 'accepted', 'rejected'
                      )),
  ai_rationale        text,
  ai_run_id           uuid,
  reviewed_by         uuid references auth.users(id) on delete set null,
  reviewed_at         timestamptz,
  created_by          uuid references auth.users(id) on delete set null,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  unique (id, project_id),
  unique (source_id, start_offset, end_offset),
  foreign key (source_id, project_id)
    references research_sources(id, project_id) on delete cascade,
  foreign key (ai_run_id, project_id)
    references ai_runs(id, project_id) on delete set null (ai_run_id),
  check (end_offset > start_offset),
  check (origin <> 'ai' or ai_rationale is not null),
  check (validation_status = 'suggested' or reviewed_at is not null)
);

-- A flag's text must be exactly the span of the source it points at.
create or replace function require_verbatim_pii_flag()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  source_text text;
begin
  select s.content_text into source_text
  from public.research_sources s
  where s.id = new.source_id;

  if source_text is null
     or substr(source_text, new.start_offset + 1, new.end_offset - new.start_offset) is distinct from new.content then
    raise exception 'personal-data flag must match the source text at the given position'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger pii_flags_verbatim
  before insert or update of content, start_offset, end_offset, source_id on pii_flags
  for each row execute function require_verbatim_pii_flag();

select km_enable_project_rls('pii_flags'::regclass);
select km_add_updated_at_trigger('pii_flags'::regclass);
create index if not exists pii_flags_source_idx on pii_flags (source_id, start_offset);
select km_index_foreign_keys('pii_flags'::regclass);

-- 5. AI-proposed tags ----------------------------------------------------------------

alter table tags
  add column if not exists origin text not null default 'human'
    check (origin in ('human', 'ai', 'import'));

-- Suggestion counts per source, for badges in lists.
create or replace function source_ai_suggestion_counts(p_project_id uuid)
returns table (
  source_id     uuid,
  evidence      integer,
  pii           integer
)
language sql
stable
security invoker
set search_path = ''
as $$
  select s.id,
    (select count(*)::integer from public.evidence e
      where e.source_id = s.id and e.validation_status = 'suggested'),
    (select count(*)::integer from public.pii_flags f
      where f.source_id = s.id and f.validation_status = 'suggested')
  from public.research_sources s
  where s.project_id = p_project_id;
$$;

revoke all on function source_ai_suggestion_counts(uuid) from public, anon;
grant execute on function source_ai_suggestion_counts(uuid) to authenticated;

-- 6. Plans ------------------------------------------------------------------

create table if not exists workspace_plans (
  workspace_id  uuid primary key references workspaces(id) on delete cascade,
  plan          text not null default 'free' check (plan in ('free', 'paid')),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

alter table workspace_plans enable row level security;

-- Read only: no insert, update or delete policy, so a member can't upgrade themselves.
create policy "workspace_plans_select" on workspace_plans
  for select to authenticated
  using (public.is_workspace_member(workspace_id));

revoke insert, update, delete on workspace_plans from anon, authenticated;

select km_add_updated_at_trigger('workspace_plans'::regclass);
