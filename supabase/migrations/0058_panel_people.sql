-- Migration: 0058_panel_people
-- Roadmap Phase 9e step 1. A project's participant panel: people who can be
-- invited to studies, with contact details. Contact details are personal data,
-- so they live apart from the pseudonymous participants and are readable only
-- by editors (not viewers or project guests who only read). AI, search and
-- exports never read this table.
--
--   panel_people
--     contact_status: available | invited | do_not_contact
--     participant_id: set once the person takes part in a study
--   Free workspaces keep at most 25 people per project (trigger); paid plans
--   have no cap.

create table if not exists public.panel_people (
  id                 uuid primary key default gen_random_uuid(),
  project_id         uuid not null references public.projects(id) on delete cascade,
  name               text not null check (char_length(name) between 1 and 200),
  email              text not null check (char_length(email) between 3 and 320),
  segment            text check (segment is null or char_length(segment) <= 200),
  notes              text check (notes is null or char_length(notes) <= 2000),
  contact_status     text not null default 'available'
                       check (contact_status in ('available', 'invited', 'do_not_contact')),
  last_contacted_at  timestamptz,
  participant_id     uuid,
  created_by         uuid references auth.users(id) on delete set null,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  foreign key (participant_id, project_id) references public.participants(id, project_id)
    on delete set null (participant_id)
);

create unique index if not exists panel_people_email_key
  on public.panel_people (project_id, lower(email));

alter table public.panel_people enable row level security;

create policy "project_editor_read" on public.panel_people
  for select to authenticated using (public.is_project_editor(project_id));
create policy "project_editor_insert" on public.panel_people
  for insert to authenticated with check (public.is_project_editor(project_id));
create policy "project_editor_update" on public.panel_people
  for update to authenticated
  using (public.is_project_editor(project_id))
  with check (public.is_project_editor(project_id));
create policy "project_editor_delete" on public.panel_people
  for delete to authenticated using (public.is_project_editor(project_id));

select km_add_updated_at_trigger('public.panel_people'::regclass);
select km_index_foreign_keys('public.panel_people'::regclass);

-- Free plan: 25 people per project.
create or replace function public.enforce_panel_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_workspace uuid;
begin
  select workspace_id into v_workspace from public.projects where id = new.project_id;
  if public.workspace_effective_plan(v_workspace) = 'free'
     and (select count(*) from public.panel_people p where p.project_id = new.project_id) >= 25 then
    raise exception 'panel_limit' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
revoke all on function public.enforce_panel_limit() from public, anon, authenticated;

drop trigger if exists panel_people_enforce_limit on public.panel_people;
create trigger panel_people_enforce_limit
  before insert on public.panel_people
  for each row execute function public.enforce_panel_limit();
