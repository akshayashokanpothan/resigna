-- Migration: 0034_researcher_notes
-- Researcher notes: an optional add-on to a source (usually an interview), kept
-- apart from the participant's words.
--   - Notes are NOT evidence rows. Insights, observations and themes link to
--     evidence only, so a note can never create or ground an insight on its
--     own; it can only sit beside participant evidence (support-only).
--   - research_sources.notes_text is what the researcher pasted or uploaded;
--     source_notes holds it split into lines, each optionally anchored to a
--     moment in the transcript (notes_have_timestamps).
--   - studies.ai_include_researcher_notes is the per-study switch for AI.
--   - ai_eligible_notes() is the consent and sensitivity filter AI reads
--     notes through, the same rules as ai_eligible_evidence().

-- 1. Columns ------------------------------------------------------------------

alter table public.research_sources
  add column if not exists notes_text text
    check (notes_text is null or char_length(notes_text) between 1 and 100000),
  add column if not exists notes_have_timestamps boolean not null default false;

alter table public.studies
  add column if not exists ai_include_researcher_notes boolean not null default true;

-- 2. Notes, one row per line ----------------------------------------------------

create table if not exists public.source_notes (
  id                 uuid primary key default gen_random_uuid(),
  project_id         uuid not null references public.projects(id) on delete cascade,
  source_id          uuid not null,
  ordinal            integer not null check (ordinal >= 0),
  content            text not null check (char_length(content) between 1 and 4000),
  -- Set when the line started with a time and the source has timestamps on.
  start_ms           integer check (start_ms is null or start_ms >= 0),
  -- The transcript segment the note sits at (the last one that started at or
  -- before start_ms). Null when the note has no time, the transcript has no
  -- timing, or the time is past the end of the transcript.
  anchor_segment_id  uuid,
  created_at         timestamptz not null default now(),
  unique (source_id, ordinal),
  foreign key (source_id, project_id)
    references public.research_sources(id, project_id) on delete cascade,
  foreign key (anchor_segment_id, project_id)
    references public.source_segments(id, project_id) on delete set null (anchor_segment_id)
);

select km_enable_project_rls('public.source_notes'::regclass);
select km_index_foreign_keys('public.source_notes'::regclass);

-- 3. Save a source's notes in one step ---------------------------------------------
-- p_lines: [{ "content": "...", "ts_ms": 760000 | null }, ...] in order.
-- Replaces the notes (an empty text clears them). Security invoker: RLS decides
-- who may write, so viewers cannot.

create or replace function public.replace_source_notes(
  p_source_id uuid,
  p_notes_text text,
  p_have_timestamps boolean,
  p_lines jsonb
)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_project_id uuid;
  v_text text := nullif(btrim(coalesce(p_notes_text, '')), '');
  v_max_ms integer;
  v_count integer := 0;
begin
  select s.project_id into v_project_id
  from public.research_sources s
  where s.id = p_source_id;

  if v_project_id is null then
    raise exception 'source not found' using errcode = 'no_data_found';
  end if;

  update public.research_sources
  set notes_text = v_text,
      notes_have_timestamps = case when v_text is null then false else coalesce(p_have_timestamps, false) end
  where id = p_source_id;

  -- RLS can hide the row from a viewer: the update then changes nothing.
  if not found then
    raise exception 'not allowed to change this source' using errcode = 'insufficient_privilege';
  end if;

  delete from public.source_notes where source_id = p_source_id;

  if v_text is null or p_lines is null or jsonb_typeof(p_lines) <> 'array' then
    return 0;
  end if;

  -- How far the transcript reaches: its last timed segment, plus a minute of grace.
  select max(coalesce(g.end_ms, g.start_ms)) + 60000 into v_max_ms
  from public.source_segments g
  where g.source_id = p_source_id and g.start_ms is not null;

  insert into public.source_notes (project_id, source_id, ordinal, content, start_ms, anchor_segment_id)
  select
    v_project_id,
    p_source_id,
    (l.ord - 1)::integer,
    l.content,
    case when coalesce(p_have_timestamps, false) then l.ts_ms end,
    case
      when coalesce(p_have_timestamps, false) and l.ts_ms is not null and l.ts_ms <= v_max_ms then
        (select g.id
           from public.source_segments g
          where g.source_id = p_source_id
            and g.start_ms is not null
            and g.start_ms <= l.ts_ms
          order by g.start_ms desc, g.ordinal desc
          limit 1)
    end
  from (
    select e.ord,
           e.item ->> 'content' as content,
           (e.item ->> 'ts_ms')::integer as ts_ms
    from jsonb_array_elements(p_lines) with ordinality as e(item, ord)
  ) l
  where nullif(btrim(l.content), '') is not null;

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function public.replace_source_notes(uuid, text, boolean, jsonb) from public, anon;
grant execute on function public.replace_source_notes(uuid, text, boolean, jsonb) to authenticated;

-- 4. The AI filter for notes ----------------------------------------------------------
-- Notes AI may read: the source is ready, not sensitive (unless the study
-- allows it), the source's participant has not withdrawn (limited consent only
-- if the study allows it), and the study switch for notes is on. Participants
-- come back by label only. Security invoker, so RLS still limits the project.

create or replace function public.ai_eligible_notes(p_project_id uuid, p_study_id uuid default null)
returns table (
  note_id            uuid,
  source_id          uuid,
  study_id           uuid,
  participant_id     uuid,
  participant_label  text,
  content            text,
  start_ms           integer
)
language sql
stable
security invoker
set search_path = ''
as $$
  select n.id, n.source_id, s.study_id, p.id, p.label, n.content, n.start_ms
  from public.source_notes n
  join public.research_sources s on s.id = n.source_id and s.project_id = n.project_id
  join public.studies st on st.id = s.study_id and st.project_id = s.project_id
  left join public.participants p on p.id = s.participant_id and p.project_id = s.project_id
  where n.project_id = p_project_id
    and (p_study_id is null or s.study_id = p_study_id)
    and s.status = 'ready'
    and st.ai_include_researcher_notes
    and (not s.is_sensitive or st.ai_include_sensitive_sources)
    and public.ai_participant_eligible(p.consent_status, st.ai_include_limited_consent);
$$;

revoke all on function public.ai_eligible_notes(uuid, uuid) from public, anon;
grant execute on function public.ai_eligible_notes(uuid, uuid) to authenticated;
