-- Migration: 0046_project_guests
-- Share ONE project with someone who is not in the workspace (a "guest"), as Editor or
-- Viewer, for 7 days, 30 days, until a date, or with no end.
--
--   1. project_members: who has guest access to which project, with an end time.
--   2. project_guest_invites: 7-day links (token hash only), like workspace invites.
--   3. is_project_member / is_project_editor also accept an active guest row. Every
--      project table already uses these two, so evidence, themes, insights and the rest
--      follow without touching each policy. An expired row simply stops matching.
--   4. Functions: invite, preview, accept, list, extend, change role, remove,
--      my_guest_projects, project_people (author names for the "who added it" chips).
--   5. Guests count toward the Free plan's 3 people; editor guests are billable seats.
--
-- Guests never get a workspace_members row, so workspace-wide screens (members, billing,
-- other projects, cross-project search) stay closed to them.

-- 1. Guests ------------------------------------------------------------------------

create table if not exists project_members (
  id          uuid primary key default gen_random_uuid(),
  project_id  uuid not null references public.projects(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  role        text not null check (role in ('editor', 'viewer')),
  -- null = no end date.
  expires_at  timestamptz,
  invited_by  uuid references auth.users(id) on delete set null,
  created_at  timestamptz not null default now(),
  unique (project_id, user_id)
);
create index if not exists project_members_user_idx on project_members (user_id);
create index if not exists project_members_invited_by_idx on project_members (invited_by);
create index if not exists project_members_expires_idx on project_members (expires_at) where expires_at is not null;

alter table project_members enable row level security;
revoke insert, update, delete on project_members from anon, authenticated;
-- A guest sees their own row; owners and admins see every row of the project's workspace.
create policy "project_members_select" on project_members
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or exists (select 1 from public.projects p
               where p.id = project_members.project_id and public.is_workspace_admin(p.workspace_id))
  );

-- The caller's active guest role in a project, or null.
create or replace function project_guest_role(p_project_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select g.role from public.project_members g
  where g.project_id = p_project_id
    and g.user_id = (select auth.uid())
    and (g.expires_at is null or g.expires_at > now());
$$;
revoke all on function project_guest_role(uuid) from public, anon;
grant execute on function project_guest_role(uuid) to authenticated;

-- 3. Existing access checks also accept an active guest ------------------------------

create or replace function is_project_member(p_project_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.projects p
    where p.id = p_project_id and p.deleted_at is null
      and (
        exists (select 1 from public.workspace_members m
                where m.workspace_id = p.workspace_id and m.user_id = (select auth.uid()))
        or exists (select 1 from public.project_members g
                   where g.project_id = p.id and g.user_id = (select auth.uid())
                     and (g.expires_at is null or g.expires_at > now()))
      )
  );
$$;

create or replace function is_project_editor(p_project_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.projects p
    where p.id = p_project_id and p.deleted_at is null
      and (
        exists (select 1 from public.workspace_members m
                where m.workspace_id = p.workspace_id and m.user_id = (select auth.uid())
                  and m.role in ('owner', 'admin', 'member'))
        or exists (select 1 from public.project_members g
                   where g.project_id = p.id and g.user_id = (select auth.uid())
                     and g.role = 'editor' and (g.expires_at is null or g.expires_at > now()))
      )
  );
$$;

-- A guest opens the project row (and only that one) and its workspace's name.
drop policy if exists "projects_member_select" on public.projects;
create policy "projects_member_select" on public.projects
  for select to authenticated
  using (deleted_at is null and (public.is_workspace_member(workspace_id) or public.is_project_member(id)));

-- 2. Invites ---------------------------------------------------------------------------

create table if not exists project_guest_invites (
  id            uuid primary key default gen_random_uuid(),
  project_id    uuid not null references public.projects(id) on delete cascade,
  email         text not null check (email = lower(btrim(email)) and email like '%_@_%'),
  role          text not null check (role in ('editor', 'viewer')),
  -- How long access lasts once accepted: a number of days, or a fixed end date, or neither.
  access_days   integer check (access_days is null or access_days between 1 and 3650),
  access_until  timestamptz,
  token_hash    bytea not null unique,
  invited_by    uuid references auth.users(id) on delete set null,
  created_at    timestamptz not null default now(),
  expires_at    timestamptz not null default now() + interval '7 days',
  accepted_at   timestamptz,
  accepted_by   uuid references auth.users(id) on delete set null,
  revoked_at    timestamptz,
  check (access_days is null or access_until is null)
);
create unique index if not exists project_guest_invites_open_email
  on project_guest_invites (project_id, email) where accepted_at is null and revoked_at is null;
create index if not exists project_guest_invites_invited_by_idx on project_guest_invites (invited_by);
create index if not exists project_guest_invites_accepted_by_idx on project_guest_invites (accepted_by);
alter table project_guest_invites enable row level security;
revoke all on project_guest_invites from anon, authenticated;

-- Free plan: guests (active or invited) count as people.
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
            and i.revoked_at is null and i.expires_at > now())::integer
       + (select count(distinct g.user_id) from public.project_members g
          join public.projects p on p.id = g.project_id
          where p.workspace_id = p_workspace_id and (g.expires_at is null or g.expires_at > now())
            and not exists (select 1 from public.workspace_members m
                            where m.workspace_id = p_workspace_id and m.user_id = g.user_id))::integer
       + (select count(distinct i.email) from public.project_guest_invites i
          join public.projects p on p.id = i.project_id
          where p.workspace_id = p_workspace_id and i.accepted_at is null
            and i.revoked_at is null and i.expires_at > now())::integer;
$$;

-- Editor guests are billable seats; viewer guests are free, like viewers.
create or replace function workspace_billable_seats(p_workspace_id uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select (select count(*) from public.workspace_members m
          where m.workspace_id = p_workspace_id and m.role <> 'viewer')::integer
       + (select count(distinct g.user_id) from public.project_members g
          join public.projects p on p.id = g.project_id
          where p.workspace_id = p_workspace_id and g.role = 'editor'
            and (g.expires_at is null or g.expires_at > now())
            and not exists (select 1 from public.workspace_members m
                            where m.workspace_id = p_workspace_id and m.user_id = g.user_id))::integer;
$$;
revoke all on function workspace_billable_seats(uuid) from public, anon, authenticated;

-- 4. Functions -----------------------------------------------------------------------------

create or replace function project_workspace(p_project_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$ select workspace_id from public.projects where id = p_project_id and deleted_at is null; $$;
revoke all on function project_workspace(uuid) from public, anon, authenticated;

-- Invite a guest. Returns the invite id and the link token (shown once).
create or replace function create_project_guest_invite(
  p_project_id uuid, p_email text, p_role text,
  p_access_days integer default null, p_access_until timestamptz default null
)
returns table (invite_id uuid, token text)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_ws uuid := public.project_workspace(p_project_id);
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_token text := public.invite_new_token();
  v_limit integer;
  v_id uuid;
begin
  if v_ws is null or not public.is_workspace_admin(v_ws) then
    raise exception 'only workspace owners and admins can share a project' using errcode = '42501';
  end if;
  if p_role not in ('editor', 'viewer') then raise exception 'invalid role' using errcode = '22023'; end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'invalid email' using errcode = '22023'; end if;
  if p_access_days is not null and p_access_until is not null then
    raise exception 'choose days or an end date, not both' using errcode = '22023';
  end if;
  if p_access_until is not null and p_access_until <= now() then
    raise exception 'the end date must be in the future' using errcode = '22023';
  end if;
  if exists (select 1 from public.workspace_members m join auth.users u on u.id = m.user_id
             where m.workspace_id = v_ws and lower(u.email) = v_email) then
    raise exception 'already_member' using errcode = '23505';
  end if;
  if exists (select 1 from public.project_members g join auth.users u on u.id = g.user_id
             where g.project_id = p_project_id and lower(u.email) = v_email
               and (g.expires_at is null or g.expires_at > now())) then
    raise exception 'already_guest' using errcode = '23505';
  end if;

  perform pg_advisory_xact_lock(hashtext('workspace-people:' || v_ws::text));
  update public.project_guest_invites set revoked_at = now()
  where project_id = p_project_id and email = v_email
    and accepted_at is null and revoked_at is null and expires_at <= now();
  if exists (select 1 from public.project_guest_invites i
             where i.project_id = p_project_id and i.email = v_email
               and i.accepted_at is null and i.revoked_at is null) then
    raise exception 'already_invited' using errcode = '23505';
  end if;
  v_limit := public.workspace_people_limit(v_ws);
  if v_limit is not null and public.workspace_people_count(v_ws) >= v_limit then
    raise exception 'people_limit' using errcode = 'P0001';
  end if;

  insert into public.project_guest_invites
    (project_id, email, role, access_days, access_until, token_hash, invited_by)
  values (p_project_id, v_email, p_role, p_access_days, p_access_until,
          sha256(convert_to(v_token, 'UTF8')), (select auth.uid()))
  returning id into v_id;
  return query select v_id, v_token;
end;
$$;

-- What the invite page shows before joining.
create or replace function project_guest_invite_preview(p_token text)
returns table (
  project_name text, workspace_name text, inviter_name text, email text, role text,
  status text, expires_at timestamptz, access_days integer, access_until timestamptz,
  email_matches boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select p.name, w.name,
         coalesce(nullif(inv.raw_user_meta_data->>'name', ''), nullif(inv.raw_user_meta_data->>'full_name', ''), inv.email::text),
         i.email, i.role,
         case when i.accepted_at is not null then 'accepted'
              when i.revoked_at is not null then 'revoked'
              when i.expires_at <= now() then 'expired' else 'open' end,
         i.expires_at, i.access_days, i.access_until,
         lower(coalesce(me.email, '')) = i.email
  from public.project_guest_invites i
  join public.projects p on p.id = i.project_id
  join public.workspaces w on w.id = p.workspace_id
  left join auth.users inv on inv.id = i.invited_by
  left join auth.users me on me.id = (select auth.uid())
  where i.token_hash = sha256(convert_to(coalesce(p_token, ''), 'UTF8'));
$$;

-- Accept: returns the project id. The access period starts now.
create or replace function accept_project_guest_invite(p_token text)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_invite public.project_guest_invites%rowtype;
  v_uid uuid := (select auth.uid());
  v_email text;
  v_end timestamptz;
begin
  if v_uid is null then raise exception 'sign in first' using errcode = '42501'; end if;
  select * into v_invite from public.project_guest_invites
  where token_hash = sha256(convert_to(coalesce(p_token, ''), 'UTF8')) for update;
  if v_invite.id is null then raise exception 'invite not found' using errcode = 'P0002'; end if;
  if exists (select 1 from public.project_members
             where project_id = v_invite.project_id and user_id = v_uid
               and (expires_at is null or expires_at > now())) then
    return v_invite.project_id;
  end if;
  if v_invite.accepted_at is not null or v_invite.revoked_at is not null then
    raise exception 'invite_closed' using errcode = 'P0001';
  end if;
  if v_invite.expires_at <= now() then raise exception 'invite_expired' using errcode = 'P0001'; end if;
  select lower(email) into v_email from auth.users where id = v_uid;
  if v_email is distinct from v_invite.email then
    raise exception 'invite_email_mismatch' using errcode = 'P0001';
  end if;
  v_end := case when v_invite.access_days is not null then now() + make_interval(days => v_invite.access_days)
                else v_invite.access_until end;
  if v_end is not null and v_end <= now() then raise exception 'invite_expired' using errcode = 'P0001'; end if;

  insert into public.project_members (project_id, user_id, role, expires_at, invited_by)
  values (v_invite.project_id, v_uid, v_invite.role, v_end, v_invite.invited_by)
  on conflict (project_id, user_id) do update
    set role = excluded.role, expires_at = excluded.expires_at, invited_by = excluded.invited_by;
  update public.project_guest_invites set accepted_at = now(), accepted_by = v_uid where id = v_invite.id;
  return v_invite.project_id;
end;
$$;

-- Admin view: guests and open invites of a project.
create or replace function project_guest_list(p_project_id uuid)
returns table (
  kind text, id uuid, user_id uuid, email text, name text, role text,
  expires_at timestamptz, invite_expires_at timestamptz, access_days integer,
  created_at timestamptz, status text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare v_ws uuid := public.project_workspace(p_project_id);
begin
  if v_ws is null or not public.is_workspace_admin(v_ws) then
    raise exception 'project not found' using errcode = 'P0002';
  end if;
  return query
  select 'guest'::text, g.id, g.user_id, u.email::text,
         coalesce(nullif(u.raw_user_meta_data->>'name', ''), nullif(u.raw_user_meta_data->>'full_name', ''), ''),
         g.role, g.expires_at, null::timestamptz, null::integer, g.created_at,
         case when g.expires_at is not null and g.expires_at <= now() then 'ended' else 'active' end
  from public.project_members g join auth.users u on u.id = g.user_id
  where g.project_id = p_project_id
  union all
  select 'invite'::text, i.id, null::uuid, i.email, '', i.role,
         i.access_until, i.expires_at, i.access_days, i.created_at,
         case when i.expires_at <= now() then 'expired' else 'open' end
  from public.project_guest_invites i
  where i.project_id = p_project_id and i.accepted_at is null and i.revoked_at is null
  order by 1, 10;
end;
$$;

-- Change the end of a guest's access: +days from the later of now and the current end, a
-- fixed date, or none (p_clear).
create or replace function extend_project_guest(
  p_project_id uuid, p_user_id uuid,
  p_add_days integer default null, p_until timestamptz default null, p_clear boolean default false
)
returns timestamptz
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_ws uuid := public.project_workspace(p_project_id);
  v_row public.project_members%rowtype;
  v_end timestamptz;
begin
  if v_ws is null or not public.is_workspace_admin(v_ws) then
    raise exception 'only workspace owners and admins can change access' using errcode = '42501';
  end if;
  select * into v_row from public.project_members where project_id = p_project_id and user_id = p_user_id for update;
  if v_row.id is null then raise exception 'guest not found' using errcode = 'P0002'; end if;
  if p_clear then v_end := null;
  elsif p_until is not null then v_end := p_until;
  elsif p_add_days is not null and p_add_days between 1 and 3650 then
    v_end := greatest(coalesce(v_row.expires_at, now()), now()) + make_interval(days => p_add_days);
  else raise exception 'choose days, a date or no end' using errcode = '22023'; end if;
  if v_end is not null and v_end <= now() then
    raise exception 'the end date must be in the future' using errcode = '22023';
  end if;
  update public.project_members set expires_at = v_end where id = v_row.id;
  return v_end;
end;
$$;

create or replace function set_project_guest_role(p_project_id uuid, p_user_id uuid, p_role text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if not public.is_workspace_admin(public.project_workspace(p_project_id)) then
    raise exception 'only workspace owners and admins can change access' using errcode = '42501';
  end if;
  if p_role not in ('editor', 'viewer') then raise exception 'invalid role' using errcode = '22023'; end if;
  update public.project_members set role = p_role where project_id = p_project_id and user_id = p_user_id;
end;
$$;

create or replace function remove_project_guest(p_project_id uuid, p_user_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if not public.is_workspace_admin(public.project_workspace(p_project_id)) then
    raise exception 'only workspace owners and admins can change access' using errcode = '42501';
  end if;
  delete from public.project_members where project_id = p_project_id and user_id = p_user_id;
end;
$$;

create or replace function revoke_project_guest_invite(p_invite_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare v_project uuid;
begin
  select project_id into v_project from public.project_guest_invites where id = p_invite_id;
  if v_project is null or not public.is_workspace_admin(public.project_workspace(v_project)) then
    raise exception 'invite not found' using errcode = 'P0002';
  end if;
  update public.project_guest_invites set revoked_at = now()
  where id = p_invite_id and accepted_at is null and revoked_at is null;
end;
$$;

-- Projects shared with the caller as a guest (for the shell's "Shared with you").
create or replace function my_guest_projects()
returns table (
  project_id uuid, project_name text, workspace_id uuid, workspace_name text,
  role text, expires_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.name, w.id, w.name, g.role, g.expires_at
  from public.project_members g
  join public.projects p on p.id = g.project_id and p.deleted_at is null
  join public.workspaces w on w.id = p.workspace_id
  where g.user_id = (select auth.uid()) and (g.expires_at is null or g.expires_at > now())
    and not exists (select 1 from public.workspace_members m
                    where m.workspace_id = p.workspace_id and m.user_id = g.user_id)
  order by w.name, p.name;
$$;

-- Names for the "who added it" chips: workspace members and active guests of the project's
-- workspace/project, plus anyone who already authored something there.
create or replace function project_people(p_project_id uuid)
returns table (user_id uuid, name text, email text, kind text, role text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare v_ws uuid := public.project_workspace(p_project_id);
begin
  if not public.is_project_member(p_project_id) then
    raise exception 'project not found' using errcode = 'P0002';
  end if;
  return query
  select u.id,
         coalesce(nullif(u.raw_user_meta_data->>'name', ''), nullif(u.raw_user_meta_data->>'full_name', ''),
                  split_part(u.email::text, '@', 1)),
         -- Emails only for workspace admins; everyone else sees names.
         case when public.is_workspace_admin(v_ws) then u.email::text end,
         case when m.user_id is not null then 'member' else 'guest' end,
         coalesce(m.role, g.role)
  from auth.users u
  left join public.workspace_members m on m.user_id = u.id and m.workspace_id = v_ws
  left join public.project_members g on g.user_id = u.id and g.project_id = p_project_id
  where m.user_id is not null or g.user_id is not null
  order by 4, 2;
end;
$$;

revoke all on function create_project_guest_invite(uuid, text, text, integer, timestamptz) from public, anon;
revoke all on function project_guest_invite_preview(text) from public, anon;
revoke all on function accept_project_guest_invite(text) from public, anon;
revoke all on function project_guest_list(uuid) from public, anon;
revoke all on function extend_project_guest(uuid, uuid, integer, timestamptz, boolean) from public, anon;
revoke all on function set_project_guest_role(uuid, uuid, text) from public, anon;
revoke all on function remove_project_guest(uuid, uuid) from public, anon;
revoke all on function revoke_project_guest_invite(uuid) from public, anon;
revoke all on function my_guest_projects() from public, anon;
revoke all on function project_people(uuid) from public, anon;
grant execute on function create_project_guest_invite(uuid, text, text, integer, timestamptz) to authenticated;
grant execute on function project_guest_invite_preview(text) to authenticated;
grant execute on function accept_project_guest_invite(text) to authenticated;
grant execute on function project_guest_list(uuid) to authenticated;
grant execute on function extend_project_guest(uuid, uuid, integer, timestamptz, boolean) to authenticated;
grant execute on function set_project_guest_role(uuid, uuid, text) to authenticated;
grant execute on function remove_project_guest(uuid, uuid) to authenticated;
grant execute on function revoke_project_guest_invite(uuid) to authenticated;
grant execute on function my_guest_projects() to authenticated;
grant execute on function project_people(uuid) to authenticated;
