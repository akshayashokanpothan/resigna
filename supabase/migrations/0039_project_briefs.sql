-- Migration: 0039_project_briefs
-- The project brief: what the team wants to understand, the decision it informs,
-- the goal, the planned process and the starting assumptions. One row per project.
--   - Every field is optional. A project with no brief (or an empty one) behaves
--     exactly as before; the brief only gives the AI more context later.
--   - The brief is context, never evidence: nothing links to it as a source.
--   - Read for members, write for editors (km_enable_project_rls, migration 0029).

create table if not exists public.project_briefs (
  id                  uuid primary key default gen_random_uuid(),
  project_id          uuid not null unique references public.projects(id) on delete cascade,
  research_questions  text[] not null default '{}'
    check (cardinality(research_questions) <= 10),
  decision            text check (decision is null or char_length(decision) <= 1000),
  decision_owner      text check (decision_owner is null or char_length(decision_owner) <= 200),
  goal_type           text check (goal_type is null or goal_type in
                        ('explore', 'validate', 'usability', 'satisfaction', 'segment', 'other')),
  goal                text check (goal is null or char_length(goal) <= 2000),
  methods             text[] not null default '{}',
  participant_groups  text[] not null default '{}'
    check (cardinality(participant_groups) <= 10),
  timing              text check (timing is null or char_length(timing) <= 200),
  -- [{ "id": "h1", "text": "..." }, ...]
  hypotheses          jsonb not null default '[]'::jsonb
    check (jsonb_typeof(hypotheses) = 'array' and jsonb_array_length(hypotheses) <= 20),
  off_limits          text[] not null default '{}'
    check (cardinality(off_limits) <= 20),
  background          text check (background is null or char_length(background) <= 4000),
  created_by          uuid references auth.users(id) on delete set null,
  updated_by          uuid references auth.users(id) on delete set null,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

select km_enable_project_rls('public.project_briefs'::regclass);
select km_add_updated_at_trigger('public.project_briefs'::regclass);
