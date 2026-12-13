-- Migration: 0042_study_plans
-- Phase 9a "Plan and capture": a plan for each study, and its interview guide or survey.
--   - One plan per study. The plan holds the method, who to talk to, how many, the pace,
--     and the guide (sections of questions with probes) as one JSON document.
--   - The sample size and dates are worked out in the app from these fields; the
--     study's own starts_on / ends_on only change when a person presses "Use these dates".
--   - A guide can come from Resigna Basic, Motif or Chorus, or be written by hand. Whatever
--     made it, a person reviews and edits it before using it; nothing here is evidence.
--   - Read for members, write for editors (km_enable_project_rls, migration 0029).

create table if not exists public.study_plans (
  id                  uuid primary key default gen_random_uuid(),
  project_id          uuid not null references public.projects(id) on delete cascade,
  study_id            uuid not null unique,
  method              text not null default 'interview'
                        check (method in ('interview', 'survey', 'usability_test')),
  participant_groups  text[] not null default '{}'
                        check (cardinality(participant_groups) <= 10),
  -- Total people to reach; null = use the recommended number.
  sample_size         integer check (sample_size is null or sample_size between 1 and 5000),
  -- Survey only: the margin of error the sample should give, in percentage points.
  margin_pct          integer not null default 10 check (margin_pct between 1 and 20),
  session_minutes     integer not null default 45 check (session_minutes between 5 and 240),
  sessions_per_week   integer not null default 5 check (sessions_per_week between 1 and 50),
  recruit_days        integer not null default 7 check (recruit_days between 0 and 90),
  analysis_days       integer not null default 5 check (analysis_days between 0 and 90),
  -- { "sections": [ { id, title, minutes, questions: [ { id, text, kind, probes[], options[], forQuestion } ] } ] }
  guide               jsonb not null default '{"sections": []}'::jsonb
                        check (coalesce(jsonb_typeof(guide -> 'sections') = 'array', false)
                               and jsonb_array_length(guide -> 'sections') <= 20),
  guide_origin        text check (guide_origin is null or guide_origin in ('basic', 'ai', 'human')),
  guide_engine        text check (guide_engine is null or char_length(guide_engine) <= 60),
  guide_updated_at    timestamptz,
  created_by          uuid references auth.users(id) on delete set null,
  updated_by          uuid references auth.users(id) on delete set null,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  foreign key (study_id, project_id) references public.studies(id, project_id) on delete cascade
);

select km_enable_project_rls('public.study_plans'::regclass);
select km_add_updated_at_trigger('public.study_plans'::regclass);
select km_index_foreign_keys('public.study_plans'::regclass);
