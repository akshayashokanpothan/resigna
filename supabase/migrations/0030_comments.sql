-- Migration: 0030_comments
-- Phase 8b (launch readiness): comments and notifications.
--
-- Threads on insights, themes, observations and artifacts. One level of replies,
-- @mentions of workspace people, resolve, edit and delete. Everyone in the
-- workspace can read and write comments, viewers included (migration 0029: a
-- viewer "reads everything and comments"). Comments are human words only: nothing
-- here is read by AI, and AI never writes one.
--
-- Rows change only through the functions below; the tables are read-only to the app.
-- Notifications (a mention, or a reply to your comment) feed the in-app bell and a
-- daily email digest (a Vercel cron job reads them with the service role).

-- 1. Comments ------------------------------------------------------------------

create table if not exists comments (
  id           uuid primary key default gen_random_uuid(),
  project_id   uuid not null references public.projects(id) on delete cascade,
  target_type  text not null check (target_type in ('insight', 'theme', 'observation', 'artifact')),
  target_id    uuid not null,
  -- One level of replies: a reply points at a top-level comment of the same target.
  parent_id    uuid references public.comments(id) on delete cascade,
  author_id    uuid references auth.users(id) on delete set null,
  body         text not null check (char_length(body) <= 4000),
  created_at   timestamptz not null default now(),
  edited_at    timestamptz,
  -- Only top-level comments are resolved (the whole thread).
  resolved_at  timestamptz,
  resolved_by  uuid references auth.users(id) on delete set null,
  -- Deleting keeps the thread readable: the words go, the place stays.
  deleted_at   timestamptz,
  check (parent_id is null or resolved_at is null),
  check ((deleted_at is null and char_length(btrim(body)) > 0) or (deleted_at is not null and body = ''))
);

create index if not exists comments_target_idx on comments (project_id, target_type, target_id, created_at);
create index if not exists comments_parent_idx on comments (parent_id);
create index if not exists comments_author_idx on comments (author_id);
create index if not exists comments_resolved_by_idx on comments (resolved_by);

create table if not exists comment_mentions (
  comment_id  uuid not null references public.comments(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  project_id  uuid not null references public.projects(id) on delete cascade,
  primary key (comment_id, user_id)
);
create index if not exists comment_mentions_user_idx on comment_mentions (user_id);
create index if not exists comment_mentions_project_idx on comment_mentions (project_id);

alter table comments enable row level security;
alter table comment_mentions enable row level security;
drop policy if exists "comments_member_read" on comments;
create policy "comments_member_read" on comments
  for select to authenticated using (public.is_project_member(project_id));
drop policy if exists "comment_mentions_member_read" on comment_mentions;
create policy "comment_mentions_member_read" on comment_mentions
  for select to authenticated using (public.is_project_member(project_id));
revoke insert, update, delete on comments from anon, authenticated;
revoke insert, update, delete on comment_mentions from anon, authenticated;

-- When the thing commented on is deleted, its comments go with it.
create or replace function delete_comments_of_target()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.comments where target_type = tg_argv[0] and target_id = old.id;
  return old;
end;
$$;
revoke all on function delete_comments_of_target() from public, anon, authenticated;

drop trigger if exists insights_delete_comments on public.insights;
create trigger insights_delete_comments after delete on public.insights
  for each row execute function public.delete_comments_of_target('insight');
drop trigger if exists themes_delete_comments on public.themes;
create trigger themes_delete_comments after delete on public.themes
  for each row execute function public.delete_comments_of_target('theme');
drop trigger if exists observations_delete_comments on public.observations;
create trigger observations_delete_comments after delete on public.observations
  for each row execute function public.delete_comments_of_target('observation');
drop trigger if exists artifacts_delete_comments on public.artifacts;
create trigger artifacts_delete_comments after delete on public.artifacts
  for each row execute function public.delete_comments_of_target('artifact');

-- 2. Notifications -----------------------------------------------------------

create table if not exists notifications (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  kind        text not null check (kind in ('mention', 'reply')),
  project_id  uuid not null references public.projects(id) on delete cascade,
  comment_id  uuid not null references public.comments(id) on delete cascade,
  actor_id    uuid references auth.users(id) on delete set null,
  created_at  timestamptz not null default now(),
  read_at     timestamptz,
  emailed_at  timestamptz,
  unique (user_id, comment_id, kind)
);
create index if not exists notifications_user_idx on notifications (user_id, created_at desc);
create index if not exists notifications_comment_idx on notifications (comment_id);
create index if not exists notifications_project_idx on notifications (project_id);
create index if not exists notifications_actor_idx on notifications (actor_id);
create index if not exists notifications_digest_idx on notifications (created_at)
  where read_at is null and emailed_at is null;

alter table notifications enable row level security;
drop policy if exists "notifications_own_read" on notifications;
create policy "notifications_own_read" on notifications
  for select to authenticated using (user_id = (select auth.uid()));
revoke insert, update, delete on notifications from anon, authenticated;

-- 3. Helpers -------------------------------------------------------------------

-- A person's display name: their name, else their email.
create or replace function person_name(p_user_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(nullif(u.raw_user_meta_data->>'name', ''),
                  nullif(u.raw_user_meta_data->>'full_name', ''),
                  u.email::text, 'Someone')
  from auth.users u where u.id = p_user_id;
$$;
revoke all on function person_name(uuid) from public, anon, authenticated;

-- Does the target exist in this project?
create or replace function comment_target_exists(p_project_id uuid, p_type text, p_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  return case p_type
    when 'insight' then exists (select 1 from public.insights where id = p_id and project_id = p_project_id)
    when 'theme' then exists (select 1 from public.themes where id = p_id and project_id = p_project_id)
    when 'observation' then exists (select 1 from public.observations where id = p_id and project_id = p_project_id)
    when 'artifact' then exists (select 1 from public.artifacts where id = p_id and project_id = p_project_id)
    else false
  end;
end;
$$;
revoke all on function comment_target_exists(uuid, text, uuid) from public, anon, authenticated;

-- Mentions: keeps only people who belong to the project's workspace, never the
-- author, and notifies the ones that are new.
create or replace function apply_comment_mentions(p_comment_id uuid, p_mentions uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_comment public.comments%rowtype;
  v_workspace uuid;
  v_user uuid;
begin
  select * into v_comment from public.comments where id = p_comment_id;
  select workspace_id into v_workspace from public.projects where id = v_comment.project_id;
  foreach v_user in array coalesce(p_mentions, '{}') loop
    if v_user is null or v_user = v_comment.author_id then continue; end if;
    if not exists (select 1 from public.workspace_members m
                   where m.workspace_id = v_workspace and m.user_id = v_user) then continue; end if;
    insert into public.comment_mentions (comment_id, user_id, project_id)
    values (p_comment_id, v_user, v_comment.project_id)
    on conflict do nothing;
    if found then
      insert into public.notifications (user_id, kind, project_id, comment_id, actor_id)
      values (v_user, 'mention', v_comment.project_id, p_comment_id, v_comment.author_id)
      on conflict do nothing;
    end if;
  end loop;
end;
$$;
revoke all on function apply_comment_mentions(uuid, uuid[]) from public, anon, authenticated;

-- 4. Writing -------------------------------------------------------------------

create or replace function add_comment(
  p_project_id uuid, p_target_type text, p_target_id uuid, p_body text,
  p_parent_id uuid default null, p_mentions uuid[] default '{}'
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid());
  v_body text := btrim(coalesce(p_body, ''));
  v_parent public.comments%rowtype;
  v_id uuid;
begin
  if v_me is null or not public.is_project_member(p_project_id) then
    raise exception 'project not found' using errcode = 'P0002';
  end if;
  if v_body = '' then
    raise exception 'comment_empty' using errcode = '22023';
  end if;
  if char_length(v_body) > 4000 then
    raise exception 'comment_too_long' using errcode = '22023';
  end if;
  if not public.comment_target_exists(p_project_id, p_target_type, p_target_id) then
    raise exception 'target not found' using errcode = 'P0002';
  end if;
  if p_parent_id is not null then
    select * into v_parent from public.comments where id = p_parent_id;
    if v_parent.id is null or v_parent.project_id <> p_project_id
       or v_parent.target_type <> p_target_type or v_parent.target_id <> p_target_id
       or v_parent.parent_id is not null then
      raise exception 'invalid reply' using errcode = '22023';
    end if;
  end if;

  insert into public.comments (project_id, target_type, target_id, parent_id, author_id, body)
  values (p_project_id, p_target_type, p_target_id, p_parent_id, v_me, v_body)
  returning id into v_id;
  perform public.apply_comment_mentions(v_id, p_mentions);

  -- A reply tells the person who started the thread, unless they are the author or
  -- were mentioned already (that one counts as a mention).
  if p_parent_id is not null and v_parent.author_id is not null and v_parent.author_id <> v_me
     and not exists (select 1 from public.comment_mentions
                     where comment_id = v_id and user_id = v_parent.author_id)
     and exists (select 1 from public.projects p join public.workspace_members m on m.workspace_id = p.workspace_id
                 where p.id = p_project_id and m.user_id = v_parent.author_id) then
    insert into public.notifications (user_id, kind, project_id, comment_id, actor_id)
    values (v_parent.author_id, 'reply', p_project_id, v_id, v_me)
    on conflict do nothing;
  end if;
  return v_id;
end;
$$;

-- Edit your own comment. New mentions notify; people already mentioned do not.
create or replace function edit_comment(p_comment_id uuid, p_body text, p_mentions uuid[] default '{}')
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_comment public.comments%rowtype;
  v_body text := btrim(coalesce(p_body, ''));
begin
  select * into v_comment from public.comments where id = p_comment_id for update;
  if v_comment.id is null or not public.is_project_member(v_comment.project_id) then
    raise exception 'comment not found' using errcode = 'P0002';
  end if;
  if v_comment.author_id is distinct from (select auth.uid()) or v_comment.deleted_at is not null then
    raise exception 'only the author can edit a comment' using errcode = '42501';
  end if;
  if v_body = '' then raise exception 'comment_empty' using errcode = '22023'; end if;
  if char_length(v_body) > 4000 then raise exception 'comment_too_long' using errcode = '22023'; end if;
  update public.comments set body = v_body, edited_at = now() where id = p_comment_id;
  perform public.apply_comment_mentions(p_comment_id, p_mentions);
end;
$$;

-- Resolve or reopen a thread: its author, or anyone who can edit research.
create or replace function set_comment_resolved(p_comment_id uuid, p_resolved boolean)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_comment public.comments%rowtype;
  v_me uuid := (select auth.uid());
begin
  select * into v_comment from public.comments where id = p_comment_id for update;
  if v_comment.id is null or not public.is_project_member(v_comment.project_id) then
    raise exception 'comment not found' using errcode = 'P0002';
  end if;
  if v_comment.parent_id is not null then
    raise exception 'resolve the whole thread, not a reply' using errcode = '22023';
  end if;
  if v_comment.author_id is distinct from v_me and not public.is_project_editor(v_comment.project_id) then
    raise exception 'only the author or an editor can resolve a thread' using errcode = '42501';
  end if;
  update public.comments
  set resolved_at = case when p_resolved then now() end,
      resolved_by = case when p_resolved then v_me end
  where id = p_comment_id;
end;
$$;

-- Delete: the author, or an owner or admin. The thread keeps its shape.
create or replace function delete_comment(p_comment_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_comment public.comments%rowtype;
  v_workspace uuid;
begin
  select * into v_comment from public.comments where id = p_comment_id for update;
  if v_comment.id is null or not public.is_project_member(v_comment.project_id) then
    raise exception 'comment not found' using errcode = 'P0002';
  end if;
  select workspace_id into v_workspace from public.projects where id = v_comment.project_id;
  if v_comment.author_id is distinct from (select auth.uid()) and not public.is_workspace_admin(v_workspace) then
    raise exception 'only the author or an admin can delete a comment' using errcode = '42501';
  end if;
  update public.comments set body = '', deleted_at = now() where id = p_comment_id;
  delete from public.notifications where comment_id = p_comment_id;
  delete from public.comment_mentions where comment_id = p_comment_id;
end;
$$;

-- 5. Reading -------------------------------------------------------------------

-- One thread list for a target, with names (auth.users is not readable by the app).
create or replace function comment_list(p_project_id uuid, p_target_type text, p_target_id uuid)
returns table (
  id uuid, parent_id uuid, author_id uuid, author_name text, body text,
  created_at timestamptz, edited_at timestamptz,
  resolved_at timestamptz, resolved_by_name text, deleted_at timestamptz, mentions jsonb
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_project_member(p_project_id) then
    raise exception 'project not found' using errcode = 'P0002';
  end if;
  return query
  select c.id, c.parent_id, c.author_id,
         case when c.author_id is null then 'Former member' else public.person_name(c.author_id) end,
         c.body, c.created_at, c.edited_at, c.resolved_at,
         case when c.resolved_by is null then null else public.person_name(c.resolved_by) end,
         c.deleted_at,
         coalesce((select jsonb_agg(jsonb_build_object('user_id', mm.user_id, 'name', public.person_name(mm.user_id)))
                   from public.comment_mentions mm where mm.comment_id = c.id), '[]'::jsonb)
  from public.comments c
  where c.project_id = p_project_id and c.target_type = p_target_type and c.target_id = p_target_id
  order by c.created_at, c.id;
end;
$$;

-- Counts for every target in a project, so cards can show "3" without a query each.
create or replace function comment_counts(p_project_id uuid)
returns table (target_type text, target_id uuid, total integer, open_threads integer)
language sql
stable
security definer
set search_path = ''
as $$
  select c.target_type, c.target_id,
         count(*) filter (where c.deleted_at is null)::integer,
         count(*) filter (where c.parent_id is null and c.deleted_at is null and c.resolved_at is null)::integer
  from public.comments c
  where c.project_id = p_project_id and public.is_project_member(p_project_id)
  group by c.target_type, c.target_id
  having count(*) filter (where c.deleted_at is null) > 0;
$$;

-- The bell: newest first, only for projects the person can still open.
create or replace function notification_list(p_limit integer default 30)
returns table (
  id uuid, kind text, project_id uuid, project_name text, comment_id uuid,
  target_type text, target_id uuid, snippet text, actor_name text,
  created_at timestamptz, read_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select n.id, n.kind, n.project_id, p.name, n.comment_id, c.target_type, c.target_id,
         left(c.body, 140),
         case when n.actor_id is null then 'Someone' else public.person_name(n.actor_id) end,
         n.created_at, n.read_at
  from public.notifications n
  join public.comments c on c.id = n.comment_id and c.deleted_at is null
  join public.projects p on p.id = n.project_id and p.deleted_at is null
  where n.user_id = (select auth.uid()) and public.is_project_member(n.project_id)
  order by n.created_at desc
  limit least(greatest(coalesce(p_limit, 30), 1), 100);
$$;

create or replace function notification_unread_count()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer
  from public.notifications n
  join public.comments c on c.id = n.comment_id and c.deleted_at is null
  join public.projects p on p.id = n.project_id and p.deleted_at is null
  where n.user_id = (select auth.uid()) and n.read_at is null and public.is_project_member(n.project_id);
$$;

-- Mark some (or all, when p_ids is null) of your notifications read.
create or replace function mark_notifications_read(p_ids uuid[] default null)
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  update public.notifications set read_at = now()
  where user_id = (select auth.uid()) and read_at is null
    and (p_ids is null or id = any (p_ids));
$$;

revoke all on function add_comment(uuid, text, uuid, text, uuid, uuid[]) from public, anon;
revoke all on function edit_comment(uuid, text, uuid[]) from public, anon;
revoke all on function set_comment_resolved(uuid, boolean) from public, anon;
revoke all on function delete_comment(uuid) from public, anon;
revoke all on function comment_list(uuid, text, uuid) from public, anon;
revoke all on function comment_counts(uuid) from public, anon;
revoke all on function notification_list(integer) from public, anon;
revoke all on function notification_unread_count() from public, anon;
revoke all on function mark_notifications_read(uuid[]) from public, anon;
grant execute on function add_comment(uuid, text, uuid, text, uuid, uuid[]) to authenticated;
grant execute on function edit_comment(uuid, text, uuid[]) to authenticated;
grant execute on function set_comment_resolved(uuid, boolean) to authenticated;
grant execute on function delete_comment(uuid) to authenticated;
grant execute on function comment_list(uuid, text, uuid) to authenticated;
grant execute on function comment_counts(uuid) to authenticated;
grant execute on function notification_list(integer) to authenticated;
grant execute on function notification_unread_count() to authenticated;
grant execute on function mark_notifications_read(uuid[]) to authenticated;

-- 6. The daily email digest (service role only) --------------------------------

-- Unread, not yet emailed notifications older than an hour, with what the email needs.
create or replace function notifications_for_digest()
returns table (
  notification_id uuid, user_id uuid, email text, kind text, project_name text,
  actor_name text, snippet text
)
language sql
stable
security definer
set search_path = ''
as $$
  select n.id, n.user_id, u.email::text, n.kind, p.name,
         case when n.actor_id is null then 'Someone' else public.person_name(n.actor_id) end,
         left(c.body, 140)
  from public.notifications n
  join auth.users u on u.id = n.user_id
  join public.comments c on c.id = n.comment_id and c.deleted_at is null
  join public.projects p on p.id = n.project_id and p.deleted_at is null
  where n.read_at is null and n.emailed_at is null
    and n.created_at < now() - interval '1 hour'
    and exists (select 1 from public.workspace_members m where m.workspace_id = p.workspace_id and m.user_id = n.user_id)
  order by n.user_id, n.created_at;
$$;
revoke all on function notifications_for_digest() from public, anon, authenticated;

create or replace function mark_notifications_emailed(p_ids uuid[])
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  update public.notifications set emailed_at = now() where id = any (p_ids);
$$;
revoke all on function mark_notifications_emailed(uuid[]) from public, anon, authenticated;
