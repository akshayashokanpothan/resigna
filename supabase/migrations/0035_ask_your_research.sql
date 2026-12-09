-- Migration: 0035_ask_your_research
-- Ask your research (R-Agent questions with cited answers).
--   - ask_threads: one conversation, private to the person who started it.
--   - ask_messages: one question and its answer. The answer stores only the
--     model's sentences and the ids of the quotes they cite; quote text is
--     always read from evidence at display time, never stored, so a purged or
--     withdrawn quote can never be shown from here. retrieved_evidence_ids is
--     the snapshot of what the answer was built from (audit trail only).
--   - verdict: 'answered' or 'insufficient' ("Not enough evidence").
--   - feedback: thumbs up/down with an optional "wrong citation" flag.
-- RLS: a person sees and writes only their own threads and messages, and only
-- while still a member of the workspace. No other member (not even an admin)
-- can read someone's questions.

create table if not exists public.ask_threads (
  id            uuid primary key default gen_random_uuid(),
  workspace_id  uuid not null references public.workspaces(id) on delete cascade,
  user_id       uuid not null references auth.users(id) on delete cascade,
  scope         text not null default 'project' check (scope in ('project', 'study', 'workspace')),
  project_id    uuid references public.projects(id) on delete cascade,
  study_id      uuid references public.studies(id) on delete cascade,
  title         text not null check (char_length(title) between 1 and 200),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  check (scope = 'workspace' or project_id is not null),
  check (scope <> 'study' or study_id is not null)
);

create index if not exists ask_threads_user_idx on public.ask_threads (user_id, updated_at desc);
create index if not exists ask_threads_workspace_idx on public.ask_threads (workspace_id);
create index if not exists ask_threads_project_idx on public.ask_threads (project_id) where project_id is not null;
create index if not exists ask_threads_study_idx on public.ask_threads (study_id) where study_id is not null;

create table if not exists public.ask_messages (
  id                      uuid primary key default gen_random_uuid(),
  thread_id               uuid not null references public.ask_threads(id) on delete cascade,
  workspace_id            uuid not null references public.workspaces(id) on delete cascade,
  user_id                 uuid not null references auth.users(id) on delete cascade,
  question                text not null check (char_length(question) between 1 and 1000),
  verdict                 text not null check (verdict in ('answered', 'insufficient')),
  -- { sentences: [{ text, evidenceIds: [] }], counts: {...} }; null for insufficient or Basic results.
  answer                  jsonb,
  retrieved_evidence_ids  uuid[] not null default '{}',
  ai_run_id               uuid references public.ai_runs(id) on delete set null,
  engine                  text not null,
  feedback                text check (feedback in ('up', 'down')),
  feedback_wrong_citation boolean not null default false,
  created_at              timestamptz not null default now()
);

create index if not exists ask_messages_thread_idx on public.ask_messages (thread_id, created_at);
create index if not exists ask_messages_workspace_idx on public.ask_messages (workspace_id);
create index if not exists ask_messages_user_idx on public.ask_messages (user_id);
create index if not exists ask_messages_run_idx on public.ask_messages (ai_run_id) where ai_run_id is not null;

alter table public.ask_threads enable row level security;
alter table public.ask_messages enable row level security;

create policy ask_threads_own on public.ask_threads
  for all to authenticated
  using (user_id = (select auth.uid()) and public.is_workspace_member(workspace_id))
  with check (user_id = (select auth.uid()) and public.is_workspace_member(workspace_id));

create policy ask_messages_own on public.ask_messages
  for all to authenticated
  using (user_id = (select auth.uid()) and public.is_workspace_member(workspace_id))
  with check (
    user_id = (select auth.uid())
    and public.is_workspace_member(workspace_id)
    and exists (
      select 1 from public.ask_threads t
      where t.id = thread_id and t.user_id = (select auth.uid()) and t.workspace_id = ask_messages.workspace_id
    )
  );
