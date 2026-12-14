-- Migration: 0049_study_sessions
-- Roadmap Phase 9b. A researcher schedules a research session from a study:
-- Resigna creates a Google Calendar event with a Meet link and Google emails
-- the invite. A session records who was invited, when, the consent wording
-- that went into the invite, and the Google event so it can be rescheduled
-- or cancelled later. A finished session can point at the source that was
-- imported from its meeting (source_id).
--
--   study_sessions
--     Read for project members, write for editors (km_enable_project_rls).
--     The invitee's email is kept only here, never on the participant.

create table if not exists public.study_sessions (
  id               uuid primary key default gen_random_uuid(),
  project_id       uuid not null references public.projects(id) on delete cascade,
  study_id         uuid not null,
  participant_id   uuid,
  title            text not null check (char_length(title) between 1 and 200),
  starts_at        timestamptz not null,
  ends_at          timestamptz not null,
  time_zone        text not null default 'UTC' check (char_length(time_zone) between 1 and 80),
  invitee_name     text check (invitee_name is null or char_length(invitee_name) <= 200),
  invitee_email    text not null check (char_length(invitee_email) between 3 and 320),
  consent_note     text not null default '' check (char_length(consent_note) <= 2000),
  status           text not null default 'scheduled' check (status in ('scheduled', 'cancelled', 'done')),
  google_event_id  text check (google_event_id is null or char_length(google_event_id) <= 300),
  meet_url         text check (meet_url is null or char_length(meet_url) <= 500),
  connection_id    uuid references public.meeting_connections(id) on delete set null,
  source_id        uuid,
  created_by       uuid references auth.users(id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  check (ends_at > starts_at),
  foreign key (study_id, project_id) references public.studies(id, project_id) on delete cascade,
  foreign key (participant_id, project_id) references public.participants(id, project_id) on delete set null (participant_id),
  foreign key (source_id, project_id) references public.research_sources(id, project_id) on delete set null (source_id)
);

create index if not exists study_sessions_study_idx on public.study_sessions (study_id, starts_at);

select km_enable_project_rls('public.study_sessions'::regclass);
select km_add_updated_at_trigger('public.study_sessions'::regclass);
select km_index_foreign_keys('public.study_sessions'::regclass);
