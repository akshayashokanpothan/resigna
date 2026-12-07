-- Migration: 0037_survey_import
-- Survey CSV import: survey answers come in as one research source, so every
-- open-text answer is evidence like an interview quote (offset-anchored, with
-- consent, search, themes and exports working unchanged), and the raw rows are
-- kept for choice and scale answers.
--
--   survey_questions   The questions kept from the file, in order, with their
--                      kind (open, choice, scale, date). Columns the researcher
--                      ignored, and personal columns left out by default, are
--                      never stored.
--   survey_responses   One row per respondent: a code (R-001...), the answers by
--                      question number, and a one-way hash of the id the file
--                      used (the id itself is not kept).
--   import_survey()    The one step that writes all of it, so a failed import
--                      leaves nothing behind. Consent is a required choice:
--                      each import gets one group "participant" that carries
--                      it, and that is what every consent filter already reads
--                      (Not granted is stored as withdrawn: hidden from
--                      evidence, search, pages and AI).
--
-- Respondents are never linked to participants, so the code is all anyone sees.

create table if not exists public.survey_questions (
  id          uuid primary key default gen_random_uuid(),
  project_id  uuid not null references public.projects(id) on delete cascade,
  source_id   uuid not null,
  ordinal     integer not null check (ordinal >= 0),
  question    text not null check (char_length(question) between 1 and 1000),
  kind        text not null check (kind in ('open', 'choice', 'scale', 'date')),
  created_at  timestamptz not null default now(),
  unique (source_id, ordinal),
  foreign key (source_id, project_id)
    references public.research_sources(id, project_id) on delete cascade
);

create table if not exists public.survey_responses (
  id               uuid primary key default gen_random_uuid(),
  project_id       uuid not null references public.projects(id) on delete cascade,
  source_id        uuid not null,
  row_number       integer not null check (row_number > 0),
  respondent_code  text not null check (char_length(respondent_code) between 1 and 30),
  -- { "<question ordinal>": "answer text" }
  answers          jsonb not null default '{}'::jsonb check (jsonb_typeof(answers) = 'object'),
  original_id_hash text,
  created_at       timestamptz not null default now(),
  unique (source_id, respondent_code),
  foreign key (source_id, project_id)
    references public.research_sources(id, project_id) on delete cascade
);

select km_enable_project_rls('public.survey_questions'::regclass);
select km_enable_project_rls('public.survey_responses'::regclass);
select km_index_foreign_keys('public.survey_questions'::regclass);
select km_index_foreign_keys('public.survey_responses'::regclass);

-- p_questions: [{ "ordinal": 0, "question": "...", "kind": "open" }]
-- p_responses: [{ "row": 1, "code": "R-001", "answers": {"0": "..."}, "idHash": "..." }]
-- p_evidence:  [{ "content": "...", "start": 120, "end": 180, "speaker": "R-001" }]
--              offsets count characters (code points) in p_content_text.
-- Returns the new source's id. Security invoker: RLS decides who may write, so
-- a viewer cannot import.
create or replace function public.import_survey(
  p_project_id uuid,
  p_study_id uuid,
  p_title text,
  p_consent text,
  p_content_text text,
  p_questions jsonb,
  p_responses jsonb,
  p_evidence jsonb
)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_participant uuid;
  v_source uuid;
  v_label text;
  v_n integer := 1;
  v_status text;
begin
  if p_consent not in ('granted', 'limited', 'not_granted') then
    raise exception 'say whether respondents agreed to research use' using errcode = 'check_violation';
  end if;
  if coalesce(trim(p_title), '') = '' or char_length(p_title) > 150 then
    raise exception 'a survey needs a name of up to 150 characters' using errcode = 'check_violation';
  end if;
  if jsonb_typeof(p_questions) <> 'array' or jsonb_typeof(p_responses) <> 'array'
     or jsonb_typeof(p_evidence) <> 'array' then
    raise exception 'questions, responses and evidence must be lists' using errcode = 'check_violation';
  end if;
  if jsonb_array_length(p_responses) not between 1 and 5000 then
    raise exception 'a survey import takes 1 to 5000 responses' using errcode = 'check_violation';
  end if;
  if jsonb_array_length(p_questions) not between 1 and 200 then
    raise exception 'a survey import takes 1 to 200 questions' using errcode = 'check_violation';
  end if;
  if jsonb_array_length(p_evidence) > 20000 then
    raise exception 'too many answers to import at once' using errcode = 'check_violation';
  end if;
  if not exists (select 1 from public.studies s where s.id = p_study_id and s.project_id = p_project_id) then
    raise exception 'study not found' using errcode = 'no_data_found';
  end if;

  v_status := case p_consent when 'granted' then 'granted' when 'limited' then 'limited' else 'withdrawn' end;

  -- The group that carries the consent choice (labels are unique per project).
  v_label := 'Survey: ' || trim(p_title);
  while exists (select 1 from public.participants where project_id = p_project_id and label = v_label) loop
    v_n := v_n + 1;
    v_label := 'Survey: ' || trim(p_title) || ' (' || v_n || ')';
  end loop;
  insert into public.participants (project_id, label, attributes, consent_status, consent_recorded_at,
                                   consent_notes, created_by)
  values (p_project_id, v_label, jsonb_build_object('kind', 'survey_respondents'), v_status, now(),
          'Declared when the survey was imported: ' ||
            case p_consent when 'granted' then 'respondents agreed to research use'
                           when 'limited' then 'respondents agreed to limited use'
                           else 'respondents did not agree to research use' end,
          (select auth.uid()))
  returning id into v_participant;
  insert into public.study_participants (study_id, participant_id, project_id)
  values (p_study_id, v_participant, p_project_id);

  insert into public.research_sources (
    project_id, study_id, participant_id, title, source_type, input_method, content_text,
    content_sha256, mime_type, size_bytes, external_provider, external_id, imported_at, status, created_by
  ) values (
    p_project_id, p_study_id, v_participant, trim(p_title), 'survey_response', 'import', p_content_text,
    encode(sha256(convert_to(p_content_text, 'UTF8')), 'hex'), 'text/csv',
    octet_length(convert_to(p_content_text, 'UTF8')), 'csv', gen_random_uuid()::text, now(), 'ready',
    (select auth.uid())
  ) returning id into v_source;

  insert into public.survey_questions (project_id, source_id, ordinal, question, kind)
  select p_project_id, v_source, (q->>'ordinal')::integer, q->>'question', q->>'kind'
  from jsonb_array_elements(p_questions) q;

  insert into public.survey_responses (project_id, source_id, row_number, respondent_code, answers, original_id_hash)
  select p_project_id, v_source, (r->>'row')::integer, r->>'code', coalesce(r->'answers', '{}'::jsonb), r->>'idHash'
  from jsonb_array_elements(p_responses) r;

  -- One piece of evidence per kept open-text answer; the trigger on evidence
  -- checks each against the source text.
  insert into public.evidence (project_id, source_id, evidence_type, content, start_offset, end_offset,
                               speaker, origin, created_by)
  select p_project_id, v_source, 'response', e->>'content', (e->>'start')::integer, (e->>'end')::integer,
         e->>'speaker', 'import', (select auth.uid())
  from jsonb_array_elements(p_evidence) e;

  return v_source;
end;
$$;

revoke all on function public.import_survey(uuid, uuid, text, text, text, jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.import_survey(uuid, uuid, text, text, text, jsonb, jsonb, jsonb) to authenticated;
