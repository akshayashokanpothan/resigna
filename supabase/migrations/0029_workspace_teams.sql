-- Migration: 0029_workspace_teams
-- Phase 8a (launch readiness): teams. Invites by email, four roles enforced in
-- RLS, and the member functions the Settings → Members screen calls.
--
-- Roles
--   owner   one per workspace (workspaces.owner_id). Everything, plus billing
--           (8c), transfer ownership and deleting the workspace.
--   admin   invite and remove people, change roles (not the owner's), AI and
--           workspace settings, delete projects (0028).
--   member  full research work: projects, studies, sources, evidence, themes,
--           insights, artifacts. The default for an invite.
--   viewer  reads everything in the workspace, writes nothing. Free seat on paid
--           plans (Phase 8 plan, P8-7). Comments arrive in 8b.
--
-- How the database enforces it
--   Reading stays on is_project_member / is_workspace_member (any role). Every
--   write moves to is_project_editor / is_workspace_editor (owner, admin,
--   member). Every Knowledge Model table had one "for all" policy; it becomes a
--   read policy plus insert, update and delete policies. Security definer
--   functions that write check the editor role themselves.
--   Membership rows change only through the functions below, never directly.

-- 1. The viewer role -----------------------------------------------------------

alter table public.workspace_members drop constraint if exists workspace_members_role_check;
alter table public.workspace_members
  add constraint workspace_members_role_check check (role in ('owner', 'admin', 'member', 'viewer'));

-- 2. Role helpers --------------------------------------------------------------

-- The caller's role in a workspace, or null.
create or replace function workspace_role(p_workspace_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select m.role from public.workspace_members m
  where m.workspace_id = p_workspace_id
    and m.user_id = (select auth.uid());
$$;

create or replace function is_workspace_editor(p_workspace_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.workspace_members m
    where m.workspace_id = p_workspace_id
      and m.user_id = (select auth.uid())
      and m.role in ('owner', 'admin', 'member')
  );
$$;

-- Same as is_project_member (0028: projects in the trash are closed), minus viewers.
create or replace function is_project_editor(p_project_id uuid)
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
      and m.role in ('owner', 'admin', 'member')
  );
$$;

revoke all on function workspace_role(uuid) from public, anon;
revoke all on function is_workspace_editor(uuid) from public, anon;
revoke all on function is_project_editor(uuid) from public, anon;
grant execute on function workspace_role(uuid) to authenticated;
grant execute on function is_workspace_editor(uuid) to authenticated;
grant execute on function is_project_editor(uuid) to authenticated;

-- 3. Knowledge Model tables: read for every member, write for editors ----------

-- New tables made with this helper get the split policies too.
create or replace function km_enable_project_rls(p_table regclass)
returns void
language plpgsql
set search_path = ''
as $$
begin
  execute format('alter table %s enable row level security', p_table);
  execute format(
    'create policy "project_member_read" on %s for select to authenticated '
    'using (public.is_project_member(project_id))', p_table);
  execute format(
    'create policy "project_editor_insert" on %s for insert to authenticated '
    'with check (public.is_project_editor(project_id))', p_table);
  execute format(
    'create policy "project_editor_update" on %s for update to authenticated '
    'using (public.is_project_editor(project_id)) '
    'with check (public.is_project_editor(project_id))', p_table);
  execute format(
    'create policy "project_editor_delete" on %s for delete to authenticated '
    'using (public.is_project_editor(project_id))', p_table);
end;
$$;

-- Every existing table with the old single policy.
do $$
declare
  t record;
begin
  for t in
    select c.oid::regclass as tbl
    from pg_catalog.pg_policies pol
    join pg_catalog.pg_class c on c.relname = pol.tablename
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace and n.nspname = pol.schemaname
    where pol.schemaname = 'public' and pol.policyname = 'project_member_access'
  loop
    execute format('drop policy "project_member_access" on %s', t.tbl);
    perform public.km_enable_project_rls(t.tbl);
  end loop;
end;
$$;

-- FigJam board log (0025): reading stays, writing needs an editor.
drop policy if exists "project_member_writes_board_log" on public.canvas_sync_log;
create policy "project_member_writes_board_log" on public.canvas_sync_log
  for insert to authenticated
  with check (public.is_project_editor(project_id) and actor = (select auth.uid()));

-- Daily meeting import target (0026): only a project the person can write to.
drop policy if exists "owner_updates_meeting_connection" on public.meeting_connections;
create policy "owner_updates_meeting_connection" on public.meeting_connections
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and (auto_project_id is null or public.is_project_editor(auto_project_id))
  );

-- Source files (0007).
drop policy if exists "research_sources_member_access" on storage.objects;
drop policy if exists "research_sources_member_read" on storage.objects;
drop policy if exists "research_sources_editor_insert" on storage.objects;
drop policy if exists "research_sources_editor_update" on storage.objects;
drop policy if exists "research_sources_editor_delete" on storage.objects;
create policy "research_sources_member_read" on storage.objects
  for select to authenticated
  using (bucket_id = 'research-sources'
         and public.is_project_member(public.storage_path_project_id(name)));
create policy "research_sources_editor_insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'research-sources'
              and public.is_project_editor(public.storage_path_project_id(name)));
create policy "research_sources_editor_update" on storage.objects
  for update to authenticated
  using (bucket_id = 'research-sources'
         and public.is_project_editor(public.storage_path_project_id(name)))
  with check (bucket_id = 'research-sources'
              and public.is_project_editor(public.storage_path_project_id(name)));
create policy "research_sources_editor_delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'research-sources'
         and public.is_project_editor(public.storage_path_project_id(name)));

-- Projects (0028): viewers read, editors create and edit.
drop policy if exists "projects_member_insert" on public.projects;
drop policy if exists "projects_member_update" on public.projects;
create policy "projects_member_insert" on public.projects
  for insert to authenticated
  with check (deleted_at is null and deleted_by is null and public.is_workspace_editor(workspace_id));
create policy "projects_member_update" on public.projects
  for update to authenticated
  using (deleted_at is null and public.is_workspace_editor(workspace_id))
  with check (deleted_at is null and deleted_by is null and public.is_workspace_editor(workspace_id));

-- Transcription (0014): recording minutes is a write.
create or replace function record_transcription(p_project_id uuid, p_seconds numeric)
returns table (plan text, used_minutes integer, limit_minutes integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_workspace uuid := public.transcription_workspace(p_project_id);
  v_minutes integer := greatest(1, ceil(coalesce(p_seconds, 0) / 60.0)::integer);
  v_allowance record;
begin
  if not public.is_project_editor(p_project_id) then
    raise exception 'viewers can''t add recordings' using errcode = '42501';
  end if;
  if p_seconds is null or p_seconds <= 0 or p_seconds > 86400 then
    raise exception 'invalid recording length' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtext('transcription:' || v_workspace::text));
  select * into v_allowance from public.transcription_allowance(p_project_id);
  if v_allowance.limit_minutes is not null
     and v_allowance.used_minutes + v_minutes > v_allowance.limit_minutes then
    raise exception 'transcription_limit' using errcode = 'P0001';
  end if;
  insert into public.transcription_usage (workspace_id, project_id, user_id, minutes)
  values (v_workspace, p_project_id, (select auth.uid()), v_minutes);
  return query select * from public.transcription_allowance(p_project_id);
end;
$$;

-- 4. Workspaces: every member can see the workspace they belong to ------------

drop policy if exists "workspaces_member_select" on public.workspaces;
create policy "workspaces_member_select" on public.workspaces
  for select to authenticated
  using (public.is_workspace_member(id));

-- 5. Membership rows change only through functions ----------------------------

drop policy if exists "members_select" on public.workspace_members;
drop policy if exists "owner_insert_members" on public.workspace_members;
drop policy if exists "owner_update_members" on public.workspace_members;
drop policy if exists "owner_delete_members" on public.workspace_members;
create policy "members_select" on public.workspace_members
  for select to authenticated
  using (user_id = (select auth.uid()) or public.is_workspace_member(workspace_id));
revoke insert, update, delete on public.workspace_members from anon, authenticated;

-- 6. Invites --------------------------------------------------------------------

create table if not exists workspace_invites (
  id            uuid primary key default gen_random_uuid(),
  workspace_id  uuid not null references public.workspaces(id) on delete cascade,
  email         text not null check (email = lower(btrim(email)) and email like '%_@_%'),
  role          text not null default 'member' check (role in ('admin', 'member', 'viewer')),
  -- sha256 of the link's token; the token itself is never stored.
  token_hash    bytea not null unique,
  invited_by    uuid references auth.users(id) on delete set null,
  created_at    timestamptz not null default now(),
  expires_at    timestamptz not null default now() + interval '7 days',
  sent_count    integer not null default 1,
  accepted_at   timestamptz,
  accepted_by   uuid references auth.users(id) on delete set null,
  revoked_at    timestamptz
);

-- One open invite per email per workspace.
create unique index if not exists workspace_invites_open_email
  on workspace_invites (workspace_id, email)
  where accepted_at is null and revoked_at is null;
create index if not exists workspace_invites_invited_by_idx on workspace_invites (invited_by);
create index if not exists workspace_invites_accepted_by_idx on workspace_invites (accepted_by);

alter table workspace_invites enable row level security;
drop policy if exists "workspace_invites_admin_select" on workspace_invites;
create policy "workspace_invites_admin_select" on workspace_invites
  for select to authenticated
  using (public.is_workspace_admin(workspace_id));
revoke insert, update, delete on workspace_invites from anon, authenticated;

-- How many people a workspace may hold on its plan (Phase 8 plan, P8-1). Free:
-- 3, counting pending invites. Paid: no limit here (seats are billed in 8c).
create or replace function workspace_people_limit(p_workspace_id uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select case when coalesce((select wp.plan from public.workspace_plans wp
                             where wp.workspace_id = p_workspace_id), 'free') = 'paid'
              then null else 3 end;
$$;

-- People plus open invites.
create or replace function workspace_people_count(p_workspace_id uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select (select count(*) from public.workspace_members m where m.workspace_id = p_workspace_id)::integer
       + (select count(*) from public.workspace_invites i
          where i.workspace_id = p_workspace_id and i.accepted_at is null
            and i.revoked_at is null and i.expires_at > now())::integer;
$$;

revoke all on function workspace_people_limit(uuid) from public, anon;
revoke all on function workspace_people_count(uuid) from public, anon;
grant execute on function workspace_people_limit(uuid) to authenticated;
grant execute on function workspace_people_count(uuid) to authenticated;

-- A random link token: two v4 UUIDs (244 random bits), hex.
create or replace function invite_new_token()
returns text
language sql
volatile
set search_path = ''
as $$
  select replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
$$;
revoke all on function invite_new_token() from public, anon, authenticated;

-- Invite someone. Returns the invite id and the link token (shown once; the app
-- puts it in the email and the "Copy link" button).
create or replace function create_workspace_invite(p_workspace_id uuid, p_email text, p_role text)
returns table (invite_id uuid, token text)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_token text := public.invite_new_token();
  v_limit integer;
  v_id uuid;
begin
  if not public.is_workspace_admin(p_workspace_id) then
    raise exception 'only workspace owners and admins can invite people' using errcode = '42501';
  end if;
  if p_role not in ('admin', 'member', 'viewer') then
    raise exception 'invalid role' using errcode = '22023';
  end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'invalid email' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.workspace_members m join auth.users u on u.id = m.user_id
    where m.workspace_id = p_workspace_id and lower(u.email) = v_email
  ) then
    raise exception 'already_member' using errcode = '23505';
  end if;

  perform pg_advisory_xact_lock(hashtext('workspace-people:' || p_workspace_id::text));
  -- An expired open invite for the same email is closed first, so it can be sent again.
  update public.workspace_invites set revoked_at = now()
  where workspace_id = p_workspace_id and email = v_email
    and accepted_at is null and revoked_at is null and expires_at <= now();
  if exists (
    select 1 from public.workspace_invites i
    where i.workspace_id = p_workspace_id and i.email = v_email
      and i.accepted_at is null and i.revoked_at is null
  ) then
    raise exception 'already_invited' using errcode = '23505';
  end if;
  v_limit := public.workspace_people_limit(p_workspace_id);
  if v_limit is not null and public.workspace_people_count(p_workspace_id) >= v_limit then
    raise exception 'people_limit' using errcode = 'P0001';
  end if;

  insert into public.workspace_invites (workspace_id, email, role, token_hash, invited_by)
  values (p_workspace_id, v_email, p_role, sha256(convert_to(v_token, 'UTF8')), (select auth.uid()))
  returning id into v_id;
  return query select v_id, v_token;
end;
$$;

-- Send again: new token (the old link stops working), new 7-day expiry.
create or replace function renew_workspace_invite(p_invite_id uuid)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_invite public.workspace_invites%rowtype;
  v_token text := public.invite_new_token();
begin
  select * into v_invite from public.workspace_invites where id = p_invite_id for update;
  if v_invite.id is null or not public.is_workspace_admin(v_invite.workspace_id) then
    raise exception 'invite not found' using errcode = 'P0002';
  end if;
  if v_invite.accepted_at is not null or v_invite.revoked_at is not null then
    raise exception 'invite_closed' using errcode = 'P0001';
  end if;
  update public.workspace_invites
  set token_hash = sha256(convert_to(v_token, 'UTF8')),
      expires_at = now() + interval '7 days',
      sent_count = sent_count + 1,
      invited_by = (select auth.uid())
  where id = p_invite_id;
  return v_token;
end;
$$;

create or replace function revoke_workspace_invite(p_invite_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_workspace uuid;
begin
  select workspace_id into v_workspace from public.workspace_invites where id = p_invite_id;
  if v_workspace is null or not public.is_workspace_admin(v_workspace) then
    raise exception 'invite not found' using errcode = 'P0002';
  end if;
  update public.workspace_invites set revoked_at = now()
  where id = p_invite_id and accepted_at is null and revoked_at is null;
end;
$$;

-- What the invite page shows before accepting. Any signed-in person holding the
-- link can see it; nothing here is more than the email itself says.
create or replace function workspace_invite_preview(p_token text)
returns table (
  workspace_id uuid, workspace_name text, inviter_name text, email text, role text,
  status text, expires_at timestamptz, email_matches boolean, already_member boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    i.workspace_id,
    w.name,
    coalesce(nullif(inv.raw_user_meta_data->>'name', ''),
             nullif(inv.raw_user_meta_data->>'full_name', ''),
             inv.email),
    i.email,
    i.role,
    case
      when i.accepted_at is not null then 'accepted'
      when i.revoked_at is not null then 'revoked'
      when i.expires_at <= now() then 'expired'
      else 'open'
    end,
    i.expires_at,
    lower(coalesce(me.email, '')) = i.email,
    exists (select 1 from public.workspace_members m
            where m.workspace_id = i.workspace_id and m.user_id = (select auth.uid()))
  from public.workspace_invites i
  join public.workspaces w on w.id = i.workspace_id
  left join auth.users inv on inv.id = i.invited_by
  left join auth.users me on me.id = (select auth.uid())
  where i.token_hash = sha256(convert_to(coalesce(p_token, ''), 'UTF8'));
$$;

-- Join the workspace. The signed-in email must be the invited one.
create or replace function accept_workspace_invite(p_token text)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_invite public.workspace_invites%rowtype;
  v_uid uuid := (select auth.uid());
  v_email text;
begin
  if v_uid is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  select * into v_invite from public.workspace_invites
  where token_hash = sha256(convert_to(coalesce(p_token, ''), 'UTF8'))
  for update;
  if v_invite.id is null then
    raise exception 'invite not found' using errcode = 'P0002';
  end if;
  if exists (select 1 from public.workspace_members
             where workspace_id = v_invite.workspace_id and user_id = v_uid) then
    return v_invite.workspace_id;
  end if;
  if v_invite.accepted_at is not null or v_invite.revoked_at is not null then
    raise exception 'invite_closed' using errcode = 'P0001';
  end if;
  if v_invite.expires_at <= now() then
    raise exception 'invite_expired' using errcode = 'P0001';
  end if;
  select lower(email) into v_email from auth.users where id = v_uid;
  if v_email is distinct from v_invite.email then
    raise exception 'invite_email_mismatch' using errcode = 'P0001';
  end if;

  insert into public.workspace_members (workspace_id, user_id, role)
  values (v_invite.workspace_id, v_uid, v_invite.role);
  update public.workspace_invites set accepted_at = now(), accepted_by = v_uid
  where id = v_invite.id;
  return v_invite.workspace_id;
end;
$$;

-- 7. Members ------------------------------------------------------------------

-- The Members list: names and emails come from auth.users, which the app can't read.
create or replace function workspace_member_list(p_workspace_id uuid)
returns table (
  user_id uuid, email text, name text, avatar_url text, role text,
  joined_at timestamptz, last_sign_in_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_workspace_member(p_workspace_id) then
    raise exception 'workspace not found' using errcode = 'P0002';
  end if;
  return query
  select m.user_id, u.email::text,
         coalesce(nullif(u.raw_user_meta_data->>'name', ''),
                  nullif(u.raw_user_meta_data->>'full_name', ''), ''),
         coalesce(u.raw_user_meta_data->>'avatar_url', u.raw_user_meta_data->>'picture'),
         m.role, m.joined_at,
         -- Only admins see when people were last active.
         case when public.is_workspace_admin(p_workspace_id) then u.last_sign_in_at end
  from public.workspace_members m
  join auth.users u on u.id = m.user_id
  where m.workspace_id = p_workspace_id
  order by case m.role when 'owner' then 0 when 'admin' then 1 when 'member' then 2 else 3 end,
           m.joined_at;
end;
$$;

-- Change someone's role. Admins and the owner; nobody changes the owner's role
-- here (that is transfer_workspace_ownership), and only the owner makes admins.
create or replace function set_workspace_member_role(p_workspace_id uuid, p_user_id uuid, p_role text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_my_role text := public.workspace_role(p_workspace_id);
  v_their_role text;
begin
  if v_my_role not in ('owner', 'admin') or v_my_role is null then
    raise exception 'only workspace owners and admins can change roles' using errcode = '42501';
  end if;
  if p_role not in ('admin', 'member', 'viewer') then
    raise exception 'invalid role' using errcode = '22023';
  end if;
  select role into v_their_role from public.workspace_members
  where workspace_id = p_workspace_id and user_id = p_user_id for update;
  if v_their_role is null then
    raise exception 'member not found' using errcode = 'P0002';
  end if;
  if v_their_role = 'owner' then
    raise exception 'transfer ownership to change the owner''s role' using errcode = '42501';
  end if;
  if v_my_role = 'admin' and (p_role = 'admin' or v_their_role = 'admin') and p_user_id <> (select auth.uid()) then
    raise exception 'only the owner can add or change admins' using errcode = '42501';
  end if;
  update public.workspace_members set role = p_role
  where workspace_id = p_workspace_id and user_id = p_user_id;
end;
$$;

-- Remove someone, or leave (p_user_id = yourself). The owner can't leave or be
-- removed; admins can't remove other admins. Their research stays in the workspace.
create or replace function remove_workspace_member(p_workspace_id uuid, p_user_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid());
  v_my_role text := public.workspace_role(p_workspace_id);
  v_their_role text;
begin
  select role into v_their_role from public.workspace_members
  where workspace_id = p_workspace_id and user_id = p_user_id for update;
  if v_my_role is null or v_their_role is null then
    raise exception 'member not found' using errcode = 'P0002';
  end if;
  if v_their_role = 'owner' then
    raise exception 'the owner can''t leave; transfer ownership first' using errcode = '42501';
  end if;
  if p_user_id <> v_me then
    if v_my_role not in ('owner', 'admin') then
      raise exception 'only workspace owners and admins can remove people' using errcode = '42501';
    end if;
    if v_my_role = 'admin' and v_their_role = 'admin' then
      raise exception 'only the owner can remove an admin' using errcode = '42501';
    end if;
  end if;
  delete from public.workspace_members where workspace_id = p_workspace_id and user_id = p_user_id;
end;
$$;

-- Hand the workspace to another member. The old owner becomes an admin.
create or replace function transfer_workspace_ownership(p_workspace_id uuid, p_user_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid());
begin
  if public.workspace_role(p_workspace_id) is distinct from 'owner' then
    raise exception 'only the owner can transfer the workspace' using errcode = '42501';
  end if;
  if p_user_id = v_me then
    return;
  end if;
  if not exists (select 1 from public.workspace_members
                 where workspace_id = p_workspace_id and user_id = p_user_id
                   and role in ('admin', 'member')) then
    raise exception 'transfer to an admin or member of this workspace' using errcode = '22023';
  end if;
  update public.workspace_members set role = 'admin'
  where workspace_id = p_workspace_id and user_id = v_me;
  update public.workspace_members set role = 'owner'
  where workspace_id = p_workspace_id and user_id = p_user_id;
  update public.workspaces set owner_id = p_user_id where id = p_workspace_id;
end;
$$;

revoke all on function create_workspace_invite(uuid, text, text) from public, anon;
revoke all on function renew_workspace_invite(uuid) from public, anon;
revoke all on function revoke_workspace_invite(uuid) from public, anon;
revoke all on function workspace_invite_preview(text) from public, anon;
revoke all on function accept_workspace_invite(text) from public, anon;
revoke all on function workspace_member_list(uuid) from public, anon;
revoke all on function set_workspace_member_role(uuid, uuid, text) from public, anon;
revoke all on function remove_workspace_member(uuid, uuid) from public, anon;
revoke all on function transfer_workspace_ownership(uuid, uuid) from public, anon;
grant execute on function create_workspace_invite(uuid, text, text) to authenticated;
grant execute on function renew_workspace_invite(uuid) to authenticated;
grant execute on function revoke_workspace_invite(uuid) to authenticated;
grant execute on function workspace_invite_preview(text) to authenticated;
grant execute on function accept_workspace_invite(text) to authenticated;
grant execute on function workspace_member_list(uuid) to authenticated;
grant execute on function set_workspace_member_role(uuid, uuid, text) to authenticated;
grant execute on function remove_workspace_member(uuid, uuid) to authenticated;
grant execute on function transfer_workspace_ownership(uuid, uuid) to authenticated;
