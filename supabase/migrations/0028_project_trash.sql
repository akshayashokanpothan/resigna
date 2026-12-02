-- Migration: 0028_project_trash
-- Delete a project, with a 30-day trash (Akshay, 2 Dec 2026).
--
--   projects.deleted_at / deleted_by
--     A deleted project is not removed at once: it goes to the trash. While it
--     is there nobody can open it, its research, its files or its share links,
--     and it is left out of every list, search and import. A workspace owner or
--     admin can restore it. After 30 days the daily job
--     (/api/cron/project-trash) removes its uploaded files and the project row;
--     everything else in it cascades.
--
--   Who can delete
--     Only workspace owners and admins, and only archived projects. The person
--     must type "Delete <Project Name>"; trash_project checks the phrase again
--     here, so the rule holds whatever calls it.
--
--   project_delete_summary(id)   what will be removed, and whether you may
--   trash_project(id, phrase)    move an archived project to the trash
--   restore_project(id)          bring it back, still archived
--   trashed_projects(workspace)  the trash, with the day each one goes for good
--   expired_trashed_projects()   for the daily job (service role only)
--   purge_trashed_project(id)    removes one expired project for good (service role only)

alter table projects add column if not exists deleted_at timestamptz;
alter table projects add column if not exists deleted_by uuid references auth.users(id) on delete set null;

alter table projects drop constraint if exists projects_trash_archived_check;
alter table projects add constraint projects_trash_archived_check
  check (deleted_at is null or status = 'archived');

create index if not exists projects_deleted_at_idx on projects (deleted_at) where deleted_at is not null;
create index if not exists projects_deleted_by_idx on projects (deleted_by);

-- How long a project stays in the trash.
create or replace function project_trash_days()
returns integer
language sql
immutable
set search_path = ''
as $$ select 30 $$;

grant execute on function project_trash_days() to authenticated;

-- Access ----------------------------------------------------------------------
-- A project in the trash is closed to everyone. Every Knowledge Model table and
-- the research-sources bucket decide access through is_project_member, so this
-- one change closes all of them.

create or replace function is_project_member(p_project_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.projects p
    join public.workspace_members m on m.workspace_id = p.workspace_id
    where p.id = p_project_id
      and p.deleted_at is null
      and m.user_id = (select auth.uid())
  );
$$;

-- The projects table itself: members read, create and edit projects that are
-- not in the trash. Nobody deletes a row or sets deleted_at directly; that goes
-- through trash_project and the daily job.
drop policy if exists "workspace_member_access" on public.projects;
drop policy if exists "projects_member_select" on public.projects;
drop policy if exists "projects_member_insert" on public.projects;
drop policy if exists "projects_member_update" on public.projects;

create policy "projects_member_select" on public.projects
  for select to authenticated
  using (deleted_at is null and public.is_workspace_member(workspace_id));

create policy "projects_member_insert" on public.projects
  for insert to authenticated
  with check (deleted_at is null and deleted_by is null and public.is_workspace_member(workspace_id));

create policy "projects_member_update" on public.projects
  for update to authenticated
  using (deleted_at is null and public.is_workspace_member(workspace_id))
  with check (deleted_at is null and deleted_by is null and public.is_workspace_member(workspace_id));

-- Confirmation phrase -----------------------------------------------------------
-- "Delete <Project Name>": spaces around it are ignored, "delete" in any case,
-- the name exactly as it is (the same rule as the dialog, project-delete.domain.ts).

create or replace function project_delete_phrase_matches(p_phrase text, p_name text)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v text := regexp_replace(coalesce(p_phrase, ''), '^\s+|\s+$', '', 'g');
  v_name text := regexp_replace(coalesce(p_name, ''), '^\s+|\s+$', '', 'g');
begin
  if v_name = '' or lower(left(v, 6)) <> 'delete' or substr(v, 7, 1) !~ '^\s$' then
    return false;
  end if;
  return regexp_replace(substr(v, 7), '^\s+', '') = v_name;
end;
$$;

grant execute on function project_delete_phrase_matches(text, text) to authenticated;

-- What will be removed ------------------------------------------------------------
-- Security invoker: row-level security limits it to projects the caller can open.

create or replace function project_delete_summary(p_project_id uuid)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_project public.projects%rowtype;
begin
  select * into v_project from public.projects p where p.id = p_project_id;
  if v_project.id is null then
    raise exception 'project not found' using errcode = 'no_data_found';
  end if;

  return jsonb_build_object(
    'can_delete', public.is_workspace_admin(v_project.workspace_id),
    'is_archived', v_project.status = 'archived',
    'trash_days', public.project_trash_days(),
    'studies', (select count(*) from public.studies t where t.project_id = p_project_id),
    'sources', (select count(*) from public.research_sources t where t.project_id = p_project_id),
    'files', (select count(*) from public.research_sources t
              where t.project_id = p_project_id and t.storage_path is not null),
    'participants', (select count(*) from public.participants t where t.project_id = p_project_id),
    'quotes', (select count(*) from public.evidence t where t.project_id = p_project_id),
    'observations', (select count(*) from public.observations t where t.project_id = p_project_id),
    'themes', (select count(*) from public.themes t where t.project_id = p_project_id),
    'insights', (select count(*) from public.insights t where t.project_id = p_project_id),
    'opportunities', (select count(*) from public.opportunities t where t.project_id = p_project_id),
    'artifacts', (select count(*) from public.artifacts t where t.project_id = p_project_id)
  );
end;
$$;

revoke all on function project_delete_summary(uuid) from public, anon;
grant execute on function project_delete_summary(uuid) to authenticated;

-- Move to the trash -----------------------------------------------------------------

create or replace function trash_project(p_project_id uuid, p_confirmation text)
returns timestamptz
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_project public.projects%rowtype;
  v_now timestamptz := now();
begin
  select * into v_project from public.projects p
  where p.id = p_project_id and p.deleted_at is null
  for update;

  if v_project.id is null or not public.is_workspace_member(v_project.workspace_id) then
    raise exception 'project not found' using errcode = 'no_data_found';
  end if;
  if not public.is_workspace_admin(v_project.workspace_id) then
    raise exception 'only workspace owners and admins can delete projects'
      using errcode = 'insufficient_privilege';
  end if;
  if v_project.status <> 'archived' then
    raise exception 'archive the project before deleting it' using errcode = 'check_violation';
  end if;
  if not public.project_delete_phrase_matches(p_confirmation, v_project.name) then
    raise exception 'type "Delete %" to confirm', v_project.name using errcode = 'check_violation';
  end if;

  update public.projects
  set deleted_at = v_now, deleted_by = (select auth.uid())
  where id = p_project_id;

  return v_now + make_interval(days => public.project_trash_days());
end;
$$;

revoke all on function trash_project(uuid, text) from public, anon;
grant execute on function trash_project(uuid, text) to authenticated;

-- Restore -------------------------------------------------------------------------------

create or replace function restore_project(p_project_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_project public.projects%rowtype;
begin
  select * into v_project from public.projects p
  where p.id = p_project_id and p.deleted_at is not null
  for update;

  if v_project.id is null or not public.is_workspace_member(v_project.workspace_id) then
    raise exception 'project not found in the trash' using errcode = 'no_data_found';
  end if;
  if not public.is_workspace_admin(v_project.workspace_id) then
    raise exception 'only workspace owners and admins can restore projects'
      using errcode = 'insufficient_privilege';
  end if;

  update public.projects
  set deleted_at = null, deleted_by = null
  where id = p_project_id;
end;
$$;

revoke all on function restore_project(uuid) from public, anon;
grant execute on function restore_project(uuid) to authenticated;

-- The trash ---------------------------------------------------------------------------------
-- Every member of the workspace can see what is in it; can_restore says whether
-- the caller may bring it back.

create or replace function trashed_projects(p_workspace_id uuid)
returns table (
  id uuid,
  name text,
  description text,
  deleted_at timestamptz,
  deleted_by uuid,
  deleted_by_email text,
  purge_after timestamptz,
  can_restore boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    p.id,
    p.name,
    p.description,
    p.deleted_at,
    p.deleted_by,
    u.email::text,
    p.deleted_at + make_interval(days => public.project_trash_days()),
    public.is_workspace_admin(p.workspace_id)
  from public.projects p
  left join auth.users u on u.id = p.deleted_by
  where p.workspace_id = p_workspace_id
    and p.deleted_at is not null
    and public.is_workspace_member(p_workspace_id)
  order by p.deleted_at desc;
$$;

revoke all on function trashed_projects(uuid) from public, anon;
grant execute on function trashed_projects(uuid) to authenticated;

-- For the daily job: projects whose 30 days are up. Service role only.

create or replace function expired_trashed_projects(p_limit integer default 50)
returns table (id uuid)
language sql
stable
security invoker
set search_path = ''
as $$
  select p.id
  from public.projects p
  where p.deleted_at is not null
    and p.deleted_at <= now() - make_interval(days => public.project_trash_days())
  order by p.deleted_at
  limit greatest(1, least(coalesce(p_limit, 50), 200));
$$;

revoke all on function expired_trashed_projects(integer) from public, anon, authenticated;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.expired_trashed_projects(integer) to service_role;
  end if;
end $$;

-- Removes one expired project for good. Service role only (the daily job, which
-- deletes the uploaded files first). Tables are emptied leaf first rather than
-- left to the cascade: the cascade's "on delete set null" actions can run in an
-- order where they update a row whose parent is already gone (a foreign key
-- error), or update an append-only artifact version (which is refused).

create or replace function purge_trashed_project(p_project_id uuid)
returns boolean
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  t text;
begin
  if not exists (
    select 1 from public.projects p
    where p.id = p_project_id
      and p.deleted_at is not null
      and p.deleted_at <= now() - make_interval(days => public.project_trash_days())
  ) then
    return false;
  end if;

  update public.artifacts set current_version_id = null
  where project_id = p_project_id and current_version_id is not null;
  update public.decisions set superseded_by = null
  where project_id = p_project_id and superseded_by is not null;

  foreach t in array array[
    'artifact_citations', 'artifact_shares', 'canvas_sync_log', 'canvas_nodes', 'canvases',
    'artifact_versions', 'artifacts',
    'research_signal_evidence', 'research_signals',
    'decision_opportunities', 'decision_insights', 'decisions',
    'opportunity_insights', 'opportunities',
    'tag_assignments', 'tags', 'evidence_links',
    'insight_themes', 'insights', 'theme_observations', 'themes', 'observations',
    'pii_flags', 'evidence', 'source_segments', 'source_speakers', 'background_jobs',
    'research_sources', 'study_participants', 'participants', 'studies', 'ai_runs'
  ] loop
    execute format('delete from public.%I where project_id = $1', t) using p_project_id;
  end loop;

  delete from public.projects where id = p_project_id;
  return true;
end;
$$;

revoke all on function purge_trashed_project(uuid) from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.purge_trashed_project(uuid) to service_role;
  end if;
end $$;

-- Share links ---------------------------------------------------------------------------------
-- shared_artifact (0022) is security definer, so it would still serve an
-- artifact from a project in the trash. Same function, with that one check.

create or replace function shared_artifact(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_artifact  public.artifacts%rowtype;
  v_version   public.artifact_versions%rowtype;
  v_cites     jsonb;
begin
  if p_token is null or char_length(p_token) < 32 then
    return null;
  end if;

  select a.* into v_artifact
  from public.artifact_shares s
  join public.artifacts a on a.id = s.artifact_id and a.project_id = s.project_id
  join public.projects pr on pr.id = a.project_id and pr.deleted_at is null
  where s.token = p_token
    and s.revoked_at is null
    and (s.expires_at is null or s.expires_at > now())
    and a.status <> 'archived';
  if v_artifact.id is null or v_artifact.current_version_id is null then
    return null;
  end if;

  select v.* into v_version
  from public.artifact_versions v
  where v.id = v_artifact.current_version_id;

  select coalesce(jsonb_agg(c order by c->>'claim_path'), '[]'::jsonb) into v_cites
  from (
    -- Insights, themes, observations and opportunities: their words, if still standing.
    select jsonb_build_object('claim_path', ac.claim_path, 'kind', 'insight', 'label', i.statement) as c
    from public.artifact_citations ac
    join public.insights i on i.id = ac.insight_id
    where ac.version_id = v_version.id and i.validation_status <> 'rejected'
    union all
    select jsonb_build_object('claim_path', ac.claim_path, 'kind', 'theme', 'label', t.name)
    from public.artifact_citations ac
    join public.themes t on t.id = ac.theme_id
    where ac.version_id = v_version.id and t.validation_status <> 'rejected'
    union all
    select jsonb_build_object('claim_path', ac.claim_path, 'kind', 'observation', 'label', o.content)
    from public.artifact_citations ac
    join public.observations o on o.id = ac.observation_id
    where ac.version_id = v_version.id and o.validation_status <> 'rejected'
    union all
    select jsonb_build_object('claim_path', ac.claim_path, 'kind', 'opportunity', 'label', op.title)
    from public.artifact_citations ac
    join public.opportunities op on op.id = ac.opportunity_id
    where ac.version_id = v_version.id and op.validation_status <> 'rejected'
    union all
    -- Quotes: only from participants who granted consent (or none is linked),
    -- from sources that aren't sensitive, and not dismissed. Code only.
    select jsonb_build_object(
      'claim_path', ac.claim_path, 'kind', 'evidence', 'label', e.content,
      'participant', p.label
    )
    from public.artifact_citations ac
    join public.evidence e on e.id = ac.evidence_id
    join public.research_sources rs on rs.id = e.source_id and rs.project_id = e.project_id
    left join public.participants p
      on p.id = coalesce(e.participant_id, rs.participant_id) and p.project_id = e.project_id
    where ac.version_id = v_version.id
      and e.validation_status <> 'rejected'
      and not rs.is_sensitive
      and (p.id is null or p.consent_status = 'granted')
  ) cites;

  return jsonb_build_object(
    'type', v_artifact.artifact_type,
    'title', v_artifact.title,
    'version', v_version.version,
    'updatedAt', v_version.created_at,
    'content', v_version.content - 'restoredFrom',
    'citations', v_cites
  );
end;
$$;

revoke all on function shared_artifact(text) from public;
grant execute on function shared_artifact(text) to anon, authenticated;
