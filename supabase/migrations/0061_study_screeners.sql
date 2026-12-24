-- Migration: 0061_study_screeners
-- Roadmap Phase 9e step 2. A study can have one screener: a short public form
-- (/r/<token>) that people fill in to apply. Answers are scored against the
-- researcher's must-have answers and shown as a fit (strong / partial / no).
--
--   study_screeners     questions, consent wording, open or closed, token
--   screener_responses  one row per applicant; only editors can read or change
--
-- Applicants never write to the database themselves. The public route inserts
-- with the service role after checking the token, so there is no insert policy.
-- Contact details here are personal data: editor-only, never read by AI.

create table if not exists public.study_screeners (
  id            uuid primary key default gen_random_uuid(),
  project_id    uuid not null references public.projects(id) on delete cascade,
  study_id      uuid not null,
  token         text not null unique default replace(gen_random_uuid()::text, '-', ''),
  intro         text not null default '' check (char_length(intro) <= 2000),
  consent_text  text not null default '' check (char_length(consent_text) <= 2000),
  questions     jsonb not null default '[]'::jsonb check (jsonb_typeof(questions) = 'array'),
  status        text not null default 'open' check (status in ('open', 'closed')),
  created_by    uuid references auth.users(id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (study_id),
  unique (id, project_id),
  foreign key (study_id, project_id) references public.studies(id, project_id) on delete cascade
);

create table if not exists public.screener_responses (
  id               uuid primary key default gen_random_uuid(),
  project_id       uuid not null references public.projects(id) on delete cascade,
  study_id         uuid not null,
  screener_id      uuid not null,
  name             text not null check (char_length(name) between 1 and 200),
  email            text not null check (char_length(email) between 3 and 320),
  answers          jsonb not null default '{}'::jsonb check (jsonb_typeof(answers) = 'object'),
  fit              text not null check (fit in ('strong', 'partial', 'no')),
  status           text not null default 'applied'
                     check (status in ('applied', 'shortlisted', 'invited', 'booked', 'declined')),
  panel_person_id  uuid references public.panel_people(id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  foreign key (screener_id, project_id) references public.study_screeners(id, project_id) on delete cascade
);

create unique index if not exists screener_responses_email_key
  on public.screener_responses (screener_id, lower(email));
create index if not exists screener_responses_study_idx
  on public.screener_responses (study_id, created_at desc);

-- Study screeners: editors only (the questions are not secret, but the token is).
alter table public.study_screeners enable row level security;
create policy "project_editor_read" on public.study_screeners
  for select to authenticated using (public.is_project_editor(project_id));
create policy "project_editor_insert" on public.study_screeners
  for insert to authenticated with check (public.is_project_editor(project_id));
create policy "project_editor_update" on public.study_screeners
  for update to authenticated
  using (public.is_project_editor(project_id))
  with check (public.is_project_editor(project_id));
create policy "project_editor_delete" on public.study_screeners
  for delete to authenticated using (public.is_project_editor(project_id));

-- Responses: editors read, move along the pipeline and delete. No insert policy.
alter table public.screener_responses enable row level security;
create policy "project_editor_read" on public.screener_responses
  for select to authenticated using (public.is_project_editor(project_id));
create policy "project_editor_update" on public.screener_responses
  for update to authenticated
  using (public.is_project_editor(project_id))
  with check (public.is_project_editor(project_id));
create policy "project_editor_delete" on public.screener_responses
  for delete to authenticated using (public.is_project_editor(project_id));

select km_add_updated_at_trigger('public.study_screeners'::regclass);
select km_add_updated_at_trigger('public.screener_responses'::regclass);
select km_index_foreign_keys('public.study_screeners'::regclass);
select km_index_foreign_keys('public.screener_responses'::regclass);

-- Keep one open form from filling the table: 500 applicants per screener.
create or replace function public.enforce_screener_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select count(*) from public.screener_responses r where r.screener_id = new.screener_id) >= 500 then
    raise exception 'screener_full' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
revoke all on function public.enforce_screener_limit() from public, anon, authenticated;

drop trigger if exists screener_responses_enforce_limit on public.screener_responses;
create trigger screener_responses_enforce_limit
  before insert on public.screener_responses
  for each row execute function public.enforce_screener_limit();
