-- Migration: 0047_scheduled_meeting_imports
-- Upcoming meetings (Google Calendar): a researcher ticks a meeting that has
-- not happened yet; Resigna imports its transcript once the meeting is over
-- and the transcript is ready. One row per scheduled meeting and project.
--
--   status: waiting  -> not yet imported
--           imported -> became a source (source_id)
--           failed   -> gave up (last_error says why)
--
-- Only the owner of the connection sees or changes their rows. The daily job
-- (service role) also reads and updates them.

create table if not exists scheduled_meeting_imports (
  id             uuid primary key default gen_random_uuid(),
  connection_id  uuid not null references meeting_connections(id) on delete cascade,
  user_id        uuid not null default auth.uid() references auth.users(id) on delete cascade,
  project_id     uuid not null references projects(id) on delete cascade,
  study_id       uuid not null references studies(id) on delete cascade,
  event_id       text not null check (char_length(event_id) between 1 and 500),
  title          text not null check (char_length(title) between 1 and 300),
  starts_at      timestamptz not null,
  ends_at        timestamptz not null,
  status         text not null default 'waiting' check (status in ('waiting', 'imported', 'failed')),
  source_id      uuid references research_sources(id) on delete set null,
  attempts       int not null default 0,
  last_error     text check (last_error is null or char_length(last_error) <= 500),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (connection_id, project_id, event_id),
  check (ends_at > starts_at)
);

create index if not exists scheduled_meeting_imports_due_idx
  on scheduled_meeting_imports (ends_at) where status = 'waiting';
create index if not exists scheduled_meeting_imports_connection_idx
  on scheduled_meeting_imports (connection_id);

alter table scheduled_meeting_imports enable row level security;

drop policy if exists "owner_reads_scheduled_import" on scheduled_meeting_imports;
create policy "owner_reads_scheduled_import" on scheduled_meeting_imports for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "owner_adds_scheduled_import" on scheduled_meeting_imports;
create policy "owner_adds_scheduled_import" on scheduled_meeting_imports for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and public.is_project_member(project_id)
    and exists (
      select 1 from meeting_connections c
      where c.id = connection_id and c.user_id = (select auth.uid())
    )
  );

drop policy if exists "owner_updates_scheduled_import" on scheduled_meeting_imports;
create policy "owner_updates_scheduled_import" on scheduled_meeting_imports for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "owner_deletes_scheduled_import" on scheduled_meeting_imports;
create policy "owner_deletes_scheduled_import" on scheduled_meeting_imports for delete to authenticated
  using (user_id = (select auth.uid()));

revoke all on scheduled_meeting_imports from anon, authenticated;
grant select, insert, update, delete on scheduled_meeting_imports to authenticated;

create or replace function scheduled_meeting_imports_touch()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists scheduled_meeting_imports_touch on scheduled_meeting_imports;
create trigger scheduled_meeting_imports_touch before update on scheduled_meeting_imports
  for each row execute function scheduled_meeting_imports_touch();
