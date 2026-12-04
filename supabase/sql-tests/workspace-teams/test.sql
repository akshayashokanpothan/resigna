-- Workspace teams test (migration 0029): invites, the four roles in RLS, role
-- changes, leaving, removing and transferring ownership.
-- Every check prints ok; any failed check raises and stops the run.
\set ON_ERROR_STOP 1
alter table auth.users add column if not exists last_sign_in_at timestamptz;
insert into auth.users (id, email, raw_user_meta_data) values
  ('aaaaaaaa-0000-0000-0000-000000000001','owner@example.com','{"name":"Asha Owner"}'),
  ('bbbbbbbb-0000-0000-0000-000000000002','Member@Example.com','{"name":"Ben Member"}'),
  ('cccccccc-0000-0000-0000-000000000003','viewer@example.com','{}'),
  ('dddddddd-0000-0000-0000-000000000004','admin@example.com','{}'),
  ('eeeeeeee-0000-0000-0000-000000000005','stranger@example.com','{}');

-- Helpers: act as someone.
create function pg_temp.as_user(p uuid) returns void language sql as $$
  select set_config('request.jwt.claim.sub', p::text, false) $$;
\set OWNER '''aaaaaaaa-0000-0000-0000-000000000001'''
\set MEMBER '''bbbbbbbb-0000-0000-0000-000000000002'''
\set VIEWER '''cccccccc-0000-0000-0000-000000000003'''
\set ADMIN '''dddddddd-0000-0000-0000-000000000004'''
\set STRANGER '''eeeeeeee-0000-0000-0000-000000000005'''
\set P1 '''11111111-0000-0000-0000-000000000001'''

select pg_temp.as_user(:OWNER);
set role authenticated;
select id as ws from workspaces where owner_id = auth.uid() \gset
select set_config('my.ws', :'ws', false);
insert into projects (id, workspace_id, name) values (:P1, :'ws', 'Remote onboarding');
insert into studies (id, project_id, title, status) values ('51000000-0000-0000-0000-000000000001', :P1, 'Week one', 'active');
insert into observations (id, project_id, kind, content) values ('0b000000-0000-0000-0000-000000000001', :P1, 'pain_point', 'New hires wait for laptops');
select 'ok: the owner sets up a project';

-- 1. Invites -------------------------------------------------------------------
select invite_id as inv_member, token as tok_member from create_workspace_invite(:'ws', '  MEMBER@example.com ', 'member') \gset
select invite_id as inv_viewer, token as tok_viewer from create_workspace_invite(:'ws', 'viewer@example.com', 'viewer') \gset
do $$ begin
  if (select count(*) from workspace_invites) <> 2 then raise exception 'owner should see 2 invites'; end if;
  if exists (select 1 from workspace_invites where email <> lower(email)) then raise exception 'email not lowercased'; end if;
end $$;
select 'ok: the owner invites two people; emails are trimmed and lowercased';

do $$ begin
  perform create_workspace_invite(current_setting('my.ws')::uuid, 'member@example.com', 'member');
  raise exception 'duplicate invite accepted';
exception when unique_violation then null; end $$;
do $$ begin
  perform create_workspace_invite(current_setting('my.ws')::uuid, 'owner@example.com', 'member');
  raise exception 'invited an existing member';
exception when unique_violation then null; end $$;
do $$ begin
  perform create_workspace_invite(current_setting('my.ws')::uuid, 'x@example.com', 'owner');
  raise exception 'invited as owner';
exception when invalid_parameter_value then null; end $$;
do $$ begin
  perform create_workspace_invite(current_setting('my.ws')::uuid, 'not-an-email', 'member');
  raise exception 'bad email accepted';
exception when invalid_parameter_value then null; end $$;
select 'ok: duplicate, existing-member, owner-role and bad-email invites are refused';

-- Free plan: 3 people including open invites (owner + 2 invites = 3).
do $$ begin
  perform create_workspace_invite(current_setting('my.ws')::uuid, 'admin@example.com', 'admin');
  raise exception 'free plan went over 3 people';
exception when raise_exception then
  if sqlerrm <> 'people_limit' then raise; end if;
end $$;
select 'ok: the free plan holds 3 people, open invites included';

reset role;
insert into workspace_plans (workspace_id, plan, status) values (:'ws', 'pro', 'active');
set role authenticated;
select invite_id as inv_admin, token as tok_admin from create_workspace_invite(:'ws', 'admin@example.com', 'admin') \gset
select 'ok: a paid workspace has no people limit';

-- Nobody writes invites or memberships directly.
do $$ begin
  insert into workspace_invites (workspace_id, email, token_hash) values (current_setting('my.ws')::uuid, 'z@example.com', '\x00');
  raise exception 'direct invite insert';
exception when insufficient_privilege then null; end $$;
do $$ begin
  insert into workspace_members (workspace_id, user_id, role) values (current_setting('my.ws')::uuid, 'eeeeeeee-0000-0000-0000-000000000005', 'member');
  raise exception 'direct member insert';
exception when insufficient_privilege then null; end $$;
select 'ok: invites and memberships change only through functions';

-- Preview and accept.
reset role; select pg_temp.as_user(:STRANGER); set role authenticated;
select set_config('my.tok_member', :'tok_member', false);
select set_config('my.tok_viewer', :'tok_viewer', false);
select set_config('my.tok_admin', :'tok_admin', false);
do $$ declare r record; begin
  select * into r from workspace_invite_preview(current_setting('my.tok_member'));
  if r.workspace_name is null or r.status <> 'open' or r.role <> 'member' or r.email_matches
     or r.inviter_name <> 'Asha Owner' then
    raise exception 'preview wrong: %', r;
  end if;
  if exists (select 1 from workspace_invite_preview('nope')) then raise exception 'bad token previewed'; end if;
  perform accept_workspace_invite(current_setting('my.tok_member'));
  raise exception 'stranger accepted someone else''s invite';
exception when raise_exception then
  if sqlerrm <> 'invite_email_mismatch' then raise; end if;
end $$;
do $$ begin
  if exists (select 1 from workspaces where id = current_setting('my.ws')::uuid) then raise exception 'stranger sees the workspace'; end if;
  if exists (select 1 from projects) then raise exception 'stranger sees projects'; end if;
  if exists (select 1 from workspace_invites) then raise exception 'stranger sees invites'; end if;
end $$;
select 'ok: the link shows who invited you; only the invited email can accept';

reset role; select pg_temp.as_user(:MEMBER); set role authenticated;
do $$ begin
  if accept_workspace_invite(current_setting('my.tok_member')) <> current_setting('my.ws')::uuid then raise exception 'wrong workspace'; end if;
  if accept_workspace_invite(current_setting('my.tok_member')) <> current_setting('my.ws')::uuid then raise exception 'second accept should be a no-op'; end if;
  if workspace_role(current_setting('my.ws')::uuid) <> 'member' then raise exception 'not a member'; end if;
  if (select status from workspace_invite_preview(current_setting('my.tok_member'))) <> 'accepted' then raise exception 'status not accepted'; end if;
end $$;
select 'ok: the member accepts (email match ignores case); accepting twice is harmless';

reset role; select pg_temp.as_user(:VIEWER); set role authenticated;
select accept_workspace_invite(:'tok_viewer') is not null as accepted \gset
reset role; select pg_temp.as_user(:ADMIN); set role authenticated;
select accept_workspace_invite(:'tok_admin') is not null as accepted \gset
select 'ok: the viewer and the admin accept';

-- 2. What each role can do ------------------------------------------------------
-- Viewer: reads everything, writes nothing.
reset role; select pg_temp.as_user(:VIEWER); set role authenticated;
do $$ begin
  if (select count(*) from workspaces where id = current_setting('my.ws')::uuid) <> 1 then raise exception 'viewer cannot see the workspace'; end if;
  if (select count(*) from projects) <> 1 then raise exception 'viewer cannot see projects'; end if;
  if (select count(*) from observations) <> 1 then raise exception 'viewer cannot read research'; end if;
  if (select count(*) from workspace_members where workspace_id = current_setting('my.ws')::uuid) <> 4 then raise exception 'viewer cannot see the member list'; end if;
  if exists (select 1 from workspace_invites) then raise exception 'viewer sees invites'; end if;
end $$;
do $$ begin
  insert into observations (project_id, kind, content) values ('11111111-0000-0000-0000-000000000001', 'pain_point', 'viewer note');
  raise exception 'viewer inserted an observation';
exception when insufficient_privilege then null; end $$;
do $$ begin
  insert into projects (workspace_id, name) values (current_setting('my.ws')::uuid, 'viewer project');
  raise exception 'viewer created a project';
exception when insufficient_privilege then null; end $$;
do $$ begin
  insert into storage.objects (bucket_id, name) values ('research-sources', '11111111-0000-0000-0000-000000000001/x/v.txt');
  raise exception 'viewer uploaded a file';
exception when insufficient_privilege then null; end $$;
do $$ begin
  perform record_transcription('11111111-0000-0000-0000-000000000001', 60);
  raise exception 'viewer recorded transcription minutes';
exception when insufficient_privilege then null; end $$;
update observations set content = 'changed by viewer';
delete from studies;
update projects set name = 'renamed by viewer';
do $$ begin
  if exists (select 1 from observations where content = 'changed by viewer') then raise exception 'viewer updated'; end if;
  if not exists (select 1 from studies) then raise exception 'viewer deleted'; end if;
  if exists (select 1 from projects where name = 'renamed by viewer') then raise exception 'viewer renamed a project'; end if;
end $$;
do $$ begin
  perform create_workspace_invite(current_setting('my.ws')::uuid, 'v2@example.com', 'viewer');
  raise exception 'viewer invited someone';
exception when insufficient_privilege then null; end $$;
select 'ok: a viewer reads everything and writes nothing (tables, files, projects, transcription, invites)';

-- Member: full research work, no people management.
reset role; select pg_temp.as_user(:MEMBER); set role authenticated;
insert into observations (project_id, kind, content) values (:P1, 'behaviour', 'Member adds an observation');
update studies set title = 'Week one (edited)';
insert into storage.objects (bucket_id, name) values ('research-sources', '11111111-0000-0000-0000-000000000001/x/m.txt');
insert into projects (workspace_id, name) values (:'ws', 'Member project');
do $$ begin
  if not exists (select 1 from studies where title = 'Week one (edited)') then raise exception 'member could not edit'; end if;
  if exists (select 1 from workspace_invites) then raise exception 'member sees invites'; end if;
  perform create_workspace_invite(current_setting('my.ws')::uuid, 'm2@example.com', 'viewer');
  raise exception 'member invited someone';
exception when insufficient_privilege then null; end $$;
do $$ begin
  perform set_workspace_member_role(current_setting('my.ws')::uuid, 'cccccccc-0000-0000-0000-000000000003', 'member');
  raise exception 'member changed a role';
exception when insufficient_privilege then null; end $$;
select 'ok: a member does research work but cannot manage people';

-- Member list details.
do $$ declare r record; begin
  select * into r from workspace_member_list(current_setting('my.ws')::uuid) limit 1;
  if r.role <> 'owner' or r.name <> 'Asha Owner' then raise exception 'owner should be listed first: %', r; end if;
  if r.last_sign_in_at is not null then raise exception 'members should not see last active'; end if;
end $$;
select 'ok: the member list puts the owner first and hides last active from non-admins';

-- 3. Role changes ---------------------------------------------------------------
reset role; select pg_temp.as_user(:ADMIN); set role authenticated;
select set_workspace_member_role(:'ws', :VIEWER, 'member');
do $$ begin
  perform set_workspace_member_role(current_setting('my.ws')::uuid, 'cccccccc-0000-0000-0000-000000000003', 'admin');
  raise exception 'admin made another admin';
exception when insufficient_privilege then null; end $$;
do $$ begin
  perform set_workspace_member_role(current_setting('my.ws')::uuid, 'aaaaaaaa-0000-0000-0000-000000000001', 'member');
  raise exception 'admin demoted the owner';
exception when insufficient_privilege then null; end $$;
do $$ begin
  perform remove_workspace_member(current_setting('my.ws')::uuid, 'aaaaaaaa-0000-0000-0000-000000000001');
  raise exception 'admin removed the owner';
exception when insufficient_privilege then null; end $$;
do $$ begin
  if (select count(*) from workspace_invites) < 3 then raise exception 'admin cannot see invites'; end if;
end $$;
select 'ok: an admin changes member and viewer roles, not admins or the owner';

select set_workspace_member_role(:'ws', :VIEWER, 'viewer');
select remove_workspace_member(:'ws', :VIEWER);
do $$ begin
  if exists (select 1 from workspace_members where user_id = 'cccccccc-0000-0000-0000-000000000003') then raise exception 'not removed'; end if;
end $$;
reset role; select pg_temp.as_user(:VIEWER); set role authenticated;
do $$ begin
  if exists (select 1 from projects) or exists (select 1 from observations) then raise exception 'removed person still reads'; end if;
end $$;
select 'ok: a removed person loses access at once';

-- Leaving.
reset role; select pg_temp.as_user(:MEMBER); set role authenticated;
select remove_workspace_member(:'ws', :MEMBER);
do $$ begin
  if exists (select 1 from projects where id = '11111111-0000-0000-0000-000000000001') then raise exception 'left but still reads'; end if;
end $$;
reset role; select pg_temp.as_user(:OWNER); set role authenticated;
do $$ begin
  if not exists (select 1 from observations where content = 'Member adds an observation') then raise exception 'research left with the member'; end if;
  perform remove_workspace_member(current_setting('my.ws')::uuid, 'aaaaaaaa-0000-0000-0000-000000000001');
  raise exception 'owner left';
exception when insufficient_privilege then null; end $$;
select 'ok: anyone but the owner can leave; their research stays';

-- 4. Invite lifecycle -----------------------------------------------------------
select invite_id as inv_late, token as tok_late from create_workspace_invite(:'ws', 'late@example.com', 'member') \gset
select renew_workspace_invite(:'inv_late') as tok_late2 \gset
do $$ begin
  if (select sent_count from workspace_invites where email = 'late@example.com') <> 2 then raise exception 'renew not counted'; end if;
end $$;
select set_config('my.tok_late', :'tok_late', false);
do $$ begin
  if exists (select 1 from workspace_invite_preview(current_setting('my.tok_late'))) then raise exception 'old link still works after resend'; end if;
end $$;
select revoke_workspace_invite(:'inv_late');
select set_config('my.tok_late2', :'tok_late2', false);
do $$ begin
  if (select status from workspace_invite_preview(current_setting('my.tok_late2'))) <> 'revoked' then raise exception 'not revoked'; end if;
end $$;
-- An expired invite can be sent again to the same email.
select invite_id as inv_exp from create_workspace_invite(:'ws', 'exp@example.com', 'viewer') \gset
reset role;
update workspace_invites set expires_at = now() - interval '1 minute' where id = :'inv_exp';
insert into auth.users (id, email) values ('ffffffff-0000-0000-0000-000000000006', 'exp@example.com');
set role authenticated;
select invite_id as inv_exp2 from create_workspace_invite(:'ws', 'exp@example.com', 'viewer') \gset
do $$ begin
  if (select count(*) from workspace_invites where email = 'exp@example.com' and revoked_at is null) <> 1 then raise exception 'expired invite not replaced'; end if;
end $$;
select 'ok: resend makes a new link, revoke closes it, an expired invite can be sent again';

-- 5. Ownership transfer ---------------------------------------------------------
do $$ begin
  perform transfer_workspace_ownership(current_setting('my.ws')::uuid, 'eeeeeeee-0000-0000-0000-000000000005');
  raise exception 'transferred to a non-member';
exception when invalid_parameter_value then null; end $$;
select transfer_workspace_ownership(:'ws', :ADMIN);
do $$ begin
  if workspace_role(current_setting('my.ws')::uuid) <> 'admin' then raise exception 'old owner should be admin'; end if;
  if (select owner_id from workspaces where id = current_setting('my.ws')::uuid) <> 'dddddddd-0000-0000-0000-000000000004' then raise exception 'owner_id not moved'; end if;
  if (select count(*) from workspace_members where workspace_id = current_setting('my.ws')::uuid and role = 'owner') <> 1 then raise exception 'not exactly one owner'; end if;
end $$;
select 'ok: the owner hands the workspace over and becomes an admin';

-- 6. Trash still closes everything (0028 + 0029) --------------------------------
reset role;
update projects set status = 'archived', deleted_at = now() where id = :P1;
select pg_temp.as_user(:ADMIN); set role authenticated;
do $$ begin
  insert into observations (project_id, kind, content) values ('11111111-0000-0000-0000-000000000001', 'pain_point', 'into the trash');
  raise exception 'wrote into a trashed project';
exception when insufficient_privilege then null; end $$;
select 'ok: nobody writes into a project in the trash';
