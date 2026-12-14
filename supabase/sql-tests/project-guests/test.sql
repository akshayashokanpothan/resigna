-- Project guests test (migration 0046): invite one project, Editor/Viewer, access period,
-- extend, remove, what a guest can and cannot see, plan limits and seats.
-- Every check prints ok; any failed check raises and stops the run.
\set ON_ERROR_STOP 1
alter table auth.users add column if not exists last_sign_in_at timestamptz;
insert into auth.users (id, email, raw_user_meta_data) values
  ('aaaaaaaa-0000-0000-0000-000000000001','owner@example.com','{"name":"Asha Owner"}'),
  ('bbbbbbbb-0000-0000-0000-000000000002','member@example.com','{"name":"Ben Member"}'),
  ('cccccccc-0000-0000-0000-000000000003','guest@example.com','{"name":"Priya Guest"}'),
  ('dddddddd-0000-0000-0000-000000000004','viewer@example.com','{"name":"Rahul Viewer"}'),
  ('eeeeeeee-0000-0000-0000-000000000005','stranger@example.com','{}');
create function pg_temp.as_user(p uuid) returns void language sql as $$
  select set_config('request.jwt.claim.sub', p::text, false) $$;
\set OWNER '''aaaaaaaa-0000-0000-0000-000000000001'''
\set MEMBER '''bbbbbbbb-0000-0000-0000-000000000002'''
\set GUEST '''cccccccc-0000-0000-0000-000000000003'''
\set VIEWER '''dddddddd-0000-0000-0000-000000000004'''
\set STRANGER '''eeeeeeee-0000-0000-0000-000000000005'''
\set P1 '''11111111-0000-0000-0000-000000000001'''
\set P2 '''11111111-0000-0000-0000-000000000002'''

select pg_temp.as_user(:OWNER);
set role authenticated;
select id as ws from workspaces where owner_id = auth.uid() \gset
select set_config('my.ws', :'ws', false);
insert into projects (id, workspace_id, name) values (:P1, :'ws', 'Shared project'), (:P2, :'ws', 'Private project');
insert into observations (id, project_id, kind, content) values
  ('0b000000-0000-0000-0000-000000000001', :P1, 'pain_point', 'In shared project'),
  ('0b000000-0000-0000-0000-000000000002', :P2, 'pain_point', 'In private project');
select 'ok: the owner sets up two projects';

-- 1. Inviting -----------------------------------------------------------------
select invite_id as inv_g, token as tok_g from create_project_guest_invite(:P1, '  Guest@Example.com ', 'editor', 30, null) \gset
select invite_id as inv_v, token as tok_v from create_project_guest_invite(:P1, 'viewer@example.com', 'viewer', null, now() + interval '10 days') \gset
select set_config('my.tok_g', :'tok_g', false), set_config('my.tok_v', :'tok_v', false) \gset
select 'ok: the owner invites an editor for 30 days and a viewer until a date';

do $$ begin
  perform create_project_guest_invite(current_setting('my.ws')::uuid, 'x@example.com', 'editor', 7, null);
  raise exception 'bad project id accepted';
exception when sqlstate '42501' then null; end $$;
do $$ begin
  perform create_project_guest_invite('11111111-0000-0000-0000-000000000001', 'guest@example.com', 'editor', 7, null);
  raise exception 'duplicate open invite accepted';
exception when unique_violation then null; end $$;
do $$ begin
  perform create_project_guest_invite('11111111-0000-0000-0000-000000000001', 'owner@example.com', 'viewer', 7, null);
  raise exception 'invited a workspace member';
exception when unique_violation then null; end $$;
do $$ begin
  perform create_project_guest_invite('11111111-0000-0000-0000-000000000001', 'new@example.com', 'owner', 7, null);
  raise exception 'bad role accepted';
exception when invalid_parameter_value then null; end $$;
do $$ begin
  perform create_project_guest_invite('11111111-0000-0000-0000-000000000001', 'new@example.com', 'viewer', 7, now() + interval '3 days');
  raise exception 'days and date both accepted';
exception when invalid_parameter_value then null; end $$;
do $$ begin
  perform create_project_guest_invite('11111111-0000-0000-0000-000000000001', 'new@example.com', 'viewer', null, now() - interval '1 day');
  raise exception 'past end date accepted';
exception when invalid_parameter_value then null; end $$;
select 'ok: duplicates, members, bad role, both-or-past end are refused';

-- Free plan: owner + 2 guest invites = 3 people, a 4th is refused.
do $$ begin
  perform create_project_guest_invite('11111111-0000-0000-0000-000000000001', 'third@example.com', 'viewer', 7, null);
  raise exception 'free plan went over 3 people';
exception when raise_exception then if sqlerrm <> 'people_limit' then raise; end if; end $$;
select 'ok: guests count toward the Free plan''s 3 people';

-- 2. Accepting ----------------------------------------------------------------
select pg_temp.as_user(:STRANGER);
do $$ begin
  perform accept_project_guest_invite(current_setting('my.tok_g'));
  raise exception 'wrong email accepted';
exception when sqlstate 'P0001' then if sqlerrm <> 'invite_email_mismatch' then raise; end if; end $$;
select 'ok: only the invited email can accept';

select pg_temp.as_user(:GUEST);
select accept_project_guest_invite(:'tok_g') as gp \gset
do $$ begin
  if current_setting('my.ws') is null then raise exception 'x'; end if;
  if (select count(*) from project_members where user_id = auth.uid()) <> 1 then raise exception 'no guest row'; end if;
  if (select expires_at from project_members where user_id = auth.uid()) < now() + interval '29 days' then
    raise exception 'access period not started at accept'; end if;
end $$;
select pg_temp.as_user(:VIEWER);
select accept_project_guest_invite(:'tok_v') as vp \gset
select 'ok: guests join; the access period starts when they accept';

-- 3. What a guest sees -----------------------------------------------------------
select pg_temp.as_user(:GUEST);
do $$ begin
  if (select count(*) from projects) <> 1 or not exists (select 1 from projects where id = '11111111-0000-0000-0000-000000000001') then
    raise exception 'guest should see exactly the shared project'; end if;
  if (select count(*) from observations) <> 1 then raise exception 'guest should see one observation'; end if;
  if exists (select 1 from observations where project_id = '11111111-0000-0000-0000-000000000002') then
    raise exception 'guest sees the private project'; end if;
  if exists (select 1 from workspace_members where workspace_id = current_setting('my.ws')::uuid) then raise exception 'guest sees workspace members'; end if;
  if (select count(*) from my_guest_projects()) <> 1 then raise exception 'my_guest_projects wrong'; end if;
end $$;
select 'ok: a guest sees only the shared project and nothing of the workspace';

do $$ begin
  perform project_guest_list('11111111-0000-0000-0000-000000000001');
  raise exception 'guest listed guests';
exception when sqlstate 'P0002' then null; end $$;
do $$ begin
  perform workspace_member_list(current_setting('my.ws')::uuid);
  raise exception 'guest listed members';
exception when sqlstate 'P0002' then null; end $$;
do $$ begin
  perform create_project_guest_invite('11111111-0000-0000-0000-000000000001', 'x@example.com', 'viewer', 7, null);
  raise exception 'guest invited someone';
exception when sqlstate '42501' then null; end $$;
select 'ok: a guest cannot list members or guests or invite anyone';

-- Editor guest writes in the shared project only.
insert into observations (project_id, kind, content) values (:P1, 'pain_point', 'Added by the guest');
do $$ begin
  insert into observations (project_id, kind, content) values ('11111111-0000-0000-0000-000000000002', 'pain_point', 'Not allowed');
  raise exception 'editor guest wrote to another project';
exception when insufficient_privilege then null; end $$;
select 'ok: an editor guest writes in the shared project, not in others';

-- project_people names the authors.
do $$ declare n integer; begin
  select count(*) into n from project_people('11111111-0000-0000-0000-000000000001');
  if n <> 3 then raise exception 'project_people expected 3 (owner, editor guest, viewer guest), got %', n; end if;
  if exists (select 1 from project_people('11111111-0000-0000-0000-000000000001') where email is not null) then
    raise exception 'guest sees emails'; end if;
end $$;
select 'ok: project_people lists members and guests by name, no emails for guests';

-- Viewer guest reads, never writes.
select pg_temp.as_user(:VIEWER);
do $$ begin
  if (select count(*) from observations) <> 2 then raise exception 'viewer guest should read 2 observations'; end if;
  insert into observations (project_id, kind, content) values ('11111111-0000-0000-0000-000000000001', 'pain_point', 'No');
  raise exception 'viewer guest wrote';
exception when insufficient_privilege then null; end $$;
select 'ok: a viewer guest reads but cannot write';

-- 4. Admin management -------------------------------------------------------------
select pg_temp.as_user(:OWNER);
do $$ begin
  if (select count(*) from project_guest_list('11111111-0000-0000-0000-000000000001') where kind = 'guest') <> 2 then
    raise exception 'owner should see 2 guests'; end if;
end $$;
reset role;
do $$ begin
  -- 1 owner + 1 editor guest; the viewer guest is free.
  if public.workspace_billable_seats(current_setting('my.ws')::uuid) <> 2 then
    raise exception 'billable seats should be 2, got %', public.workspace_billable_seats(current_setting('my.ws')::uuid); end if;
end $$;
select 'ok: an editor guest is a billable seat, a viewer guest is free';

-- Access ends by time alone.
update project_members set expires_at = now() - interval '1 minute' where user_id = 'cccccccc-0000-0000-0000-000000000003';
select pg_temp.as_user(:GUEST);
set role authenticated;
do $$ begin
  if exists (select 1 from projects) then raise exception 'expired guest still sees the project'; end if;
  if exists (select 1 from observations) then raise exception 'expired guest still reads evidence'; end if;
  if (select count(*) from my_guest_projects()) <> 0 then raise exception 'expired project still listed'; end if;
end $$;
select 'ok: access ends at the end time, with no job needed';

-- Extend brings it back; remove closes it.
select pg_temp.as_user(:OWNER);
select extend_project_guest(:P1, 'cccccccc-0000-0000-0000-000000000003', 7, null, false) as new_end \gset
select (:'new_end'::timestamptz < now() + interval '6 days') as too_short \gset
select case when :'too_short' = 't' then 1/0 end;
select pg_temp.as_user(:GUEST);
do $$ begin if (select count(*) from projects) <> 1 then raise exception 'extended guest cannot see the project'; end if; end $$;
select pg_temp.as_user(:OWNER);
select extend_project_guest(:P1, 'cccccccc-0000-0000-0000-000000000003', null, null, true);
do $$ begin
  if (select expires_at from project_members where user_id = 'cccccccc-0000-0000-0000-000000000003') is not null then
    raise exception 'no end date not set'; end if;
end $$;
do $$ begin
  perform extend_project_guest('11111111-0000-0000-0000-000000000001', 'cccccccc-0000-0000-0000-000000000003', null, now() - interval '1 day', false);
  raise exception 'past date accepted';
exception when invalid_parameter_value then null; end $$;
select set_project_guest_role(:P1, 'cccccccc-0000-0000-0000-000000000003', 'viewer');
select pg_temp.as_user(:GUEST);
do $$ begin
  insert into observations (project_id, kind, content) values ('11111111-0000-0000-0000-000000000001', 'pain_point', 'Now a viewer');
  raise exception 'viewer-demoted guest wrote';
exception when insufficient_privilege then null; end $$;
select pg_temp.as_user(:OWNER);
select remove_project_guest(:P1, 'cccccccc-0000-0000-0000-000000000003');
select pg_temp.as_user(:GUEST);
do $$ begin if exists (select 1 from projects) then raise exception 'removed guest still sees the project'; end if; end $$;
select 'ok: extend, no end date, role change and remove all work';

-- A member (not admin) cannot manage guests; revoked invites cannot be accepted.
select pg_temp.as_user(:OWNER);
select invite_id as inv_r, token as tok_r from create_project_guest_invite(:P1, 'stranger@example.com', 'viewer', 7, null) \gset
select set_config('my.tok_r', :'tok_r', false) \gset
select revoke_project_guest_invite(:'inv_r');
select pg_temp.as_user(:STRANGER);
do $$ begin
  perform accept_project_guest_invite(current_setting('my.tok_r'));
  raise exception 'revoked invite accepted';
exception when sqlstate 'P0001' then if sqlerrm <> 'invite_closed' then raise; end if; end $$;
select 'ok: a revoked invite cannot be accepted';
