-- Agent runs test (migrations 0059 and 0060): who can start and see a run, one worker at a
-- time, and what R-Agent's own token may never do.
-- Every check prints ok; any failed check raises and stops the run.
\set ON_ERROR_STOP 1
insert into auth.users (id, email, raw_user_meta_data) values
  ('aaaaaaaa-0000-0000-0000-000000000001','owner@example.com','{"name":"Asha Owner"}'),
  ('bbbbbbbb-0000-0000-0000-000000000002','member@example.com','{"name":"Ben Member"}'),
  ('dddddddd-0000-0000-0000-000000000004','viewer@example.com','{"name":"Rahul Viewer"}'),
  ('eeeeeeee-0000-0000-0000-000000000005','stranger@example.com','{}');

-- as_user: the person in the app. as_agent: R-Agent's token for that person.
create function pg_temp.as_user(p uuid) returns void language sql as $$
  select set_config('request.jwt.claim.sub', p::text, false),
         set_config('request.jwt.claims', json_build_object('sub', p)::text, false) $$;
create function pg_temp.as_agent(p uuid) returns void language sql as $$
  select set_config('request.jwt.claim.sub', p::text, false),
         set_config('request.jwt.claims', json_build_object('sub', p, 'resigna_actor', 'agent')::text, false) $$;
-- Runs a statement that must be refused with one of the given SQL states.
create function pg_temp.refused(p_sql text, p_states text[], p_what text) returns text language plpgsql as $$
begin
  execute p_sql;
  raise exception 'NOT REFUSED: %', p_what;
exception when others then
  if sqlerrm like 'NOT REFUSED%' or not (sqlstate = any (p_states)) then
    raise exception '% (% %)', p_what, sqlstate, sqlerrm;
  end if;
  return 'ok: refused, ' || p_what;
end $$;

\set OWNER '''aaaaaaaa-0000-0000-0000-000000000001'''
\set MEMBER '''bbbbbbbb-0000-0000-0000-000000000002'''
\set VIEWER '''dddddddd-0000-0000-0000-000000000004'''
\set STRANGER '''eeeeeeee-0000-0000-0000-000000000005'''
\set P '''11111111-0000-0000-0000-000000000001'''
\set S '''22222222-0000-0000-0000-000000000001'''
\set S2 '''22222222-0000-0000-0000-000000000002'''
\set R '''33333333-0000-0000-0000-000000000001'''

select id as ws from workspaces where owner_id = :OWNER \gset
insert into workspace_members (workspace_id, user_id, role) values
  (:'ws', :MEMBER, 'member'), (:'ws', :VIEWER, 'viewer');
-- Paid, so the invite below is refused because of who asks, not the Free people limit.
insert into workspace_plans (workspace_id, plan, status) values (:'ws', 'atlas', 'active')
  on conflict (workspace_id) do update set plan = 'atlas', status = 'active';
select pg_temp.as_user(:OWNER);
set role authenticated;
insert into projects (id, workspace_id, name) values (:P, :'ws', 'Checkout');
insert into studies (id, project_id, title) values (:S, :P, 'Interviews'), (:S2, :P, 'Survey');

-- 1. Starting and seeing a run --------------------------------------------------------
insert into agent_runs (id, project_id, study_id, goal, started_by)
values (:R, :P, :S, 'prepare_findings', :OWNER);
insert into agent_run_steps (run_id, project_id, position, kind, engine) values (:R, :P, 1, 'access', 'Rules');
insert into agent_run_events (run_id, project_id, title) values (:R, :P, 'Started');
select 'ok: an editor starts a run in their own name';
select pg_temp.refused(format('insert into agent_runs (project_id, study_id, goal, started_by) values (%L, %L, ''prepare_findings'', %L)', :P, :S, :OWNER),
  array['23505'], 'a second open run on one study');
select pg_temp.refused(format('insert into agent_runs (project_id, study_id, goal, started_by) values (%L, %L, ''prepare_findings'', %L)', :P, :S2, :MEMBER),
  array['42501'], 'a run in someone else''s name');

select pg_temp.as_user(:MEMBER);
select pg_temp.refused(format('update agent_runs set started_by = %L where id = %L', :MEMBER, :R),
  array['23514'], 'taking over someone''s run');
select pg_temp.refused(format('insert into agent_run_events (run_id, project_id, title, user_id) values (%L, %L, ''x'', %L)', :R, :P, :OWNER),
  array['42501'], 'a log line in someone else''s name');
do $$ begin
  update agent_run_events set title = 'changed';
  if exists (select 1 from agent_run_events where title = 'changed') then raise exception 'the log can be changed'; end if;
  delete from agent_run_events;
  if not exists (select 1 from agent_run_events) then raise exception 'the log can be deleted'; end if;
end $$;
select 'ok: the log can only be added to';

select pg_temp.as_user(:VIEWER);
do $$ begin
  if (select count(*) from agent_runs) <> 1 then raise exception 'a viewer cannot see the run'; end if;
  update agent_runs set status = 'paused', pause_reason = 'person';
  if exists (select 1 from agent_runs where status = 'paused') then raise exception 'a viewer paused a run'; end if;
  if agent_run_claim('33333333-0000-0000-0000-000000000001') then raise exception 'a viewer claimed work'; end if;
end $$;
select pg_temp.refused(format('insert into agent_runs (project_id, study_id, goal, started_by) values (%L, %L, ''prepare_findings'', %L)', :P, :S2, :VIEWER),
  array['42501'], 'a viewer starting a run');
select pg_temp.as_user(:STRANGER);
do $$ begin
  if exists (select 1 from agent_runs) or exists (select 1 from agent_run_steps) or exists (select 1 from agent_run_events)
  then raise exception 'a stranger sees runs'; end if;
end $$;
select 'ok: viewers read, strangers see nothing';

-- 2. One worker at a time -------------------------------------------------------------
select pg_temp.as_agent(:OWNER);
do $$
declare r uuid := '33333333-0000-0000-0000-000000000001';
begin
  if not agent_run_claim(r) then raise exception 'first claim failed'; end if;
  if agent_run_claim(r) then raise exception 'two workers claimed the same run'; end if;
  update agent_runs set lease_until = now() - interval '1 second' where id = r;
  if not agent_run_claim(r) then raise exception 'an expired lease still blocks'; end if;
  update agent_runs set lease_until = null, status = 'paused', pause_reason = 'person' where id = r;
  if agent_run_claim(r) then raise exception 'a paused run was claimed'; end if;
  update agent_runs set status = 'working', pause_reason = null where id = r;
end $$;
select 'ok: one worker at a time, and a dead worker does not block for ever';

-- 3. The agent suggests, a person decides ----------------------------------------------
insert into observations (id, project_id, kind, content, origin, validation_status, ai_rationale)
values ('0b000000-0000-0000-0000-000000000001', :P, 'pain_point', 'Suggested', 'ai', 'suggested', 'why');
select 'ok: the agent can suggest';
select pg_temp.refused(format('insert into observations (project_id, kind, content) values (%L, ''pain_point'', ''x'')', :P),
  array['42501'], 'the agent writing as a person');
select pg_temp.refused($q$update observations set validation_status = 'accepted', reviewed_at = now()$q$, array['42501'], 'the agent accepting its own suggestion');
select pg_temp.refused($q$update observations set validation_status = 'rejected', reviewed_at = now()$q$, array['42501'], 'the agent dismissing a suggestion');

select pg_temp.as_user(:MEMBER);
update observations set validation_status = 'accepted', reviewed_at = now(), reviewed_by = :MEMBER;
select 'ok: a person accepts it';
select pg_temp.as_agent(:OWNER);
select pg_temp.refused($q$update observations set content = 'changed'$q$, array['42501'], 'the agent editing accepted research');
select pg_temp.refused($q$delete from observations$q$, array['42501'], 'the agent deleting accepted research');

-- 4. What never leaves or changes --------------------------------------------------------
insert into findings_pages (id, project_id, title, created_by)
values ('44444444-0000-0000-0000-000000000001', :P, 'Draft', :OWNER);
update findings_pages set intro = 'Hello';
select 'ok: the agent can write a draft findings page';
select pg_temp.refused($q$select publish_findings_page('44444444-0000-0000-0000-000000000001')$q$, array['42501'], 'the agent publishing');
select pg_temp.refused($q$delete from findings_pages$q$, array['42501'], 'the agent deleting a findings page');
select pg_temp.as_user(:OWNER);
select publish_findings_page('44444444-0000-0000-0000-000000000001') is not null as published \gset
select 'ok: a person can still publish';
select pg_temp.as_agent(:OWNER);
select pg_temp.refused($q$select create_findings_share('44444444-0000-0000-0000-000000000001')$q$, array['42501'], 'the agent sharing');
select pg_temp.refused($q$update findings_pages set intro = 'x'$q$, array['42501'], 'the agent changing a published page');
select pg_temp.refused($q$update projects set name = 'x'$q$, array['42501'], 'the agent renaming a project');
select pg_temp.refused($q$delete from studies$q$, array['42501'], 'the agent deleting a study');
select pg_temp.refused(format($q$insert into participants (project_id, label) values (%L, 'P1')$q$, :P), array['42501'], 'the agent adding a participant');
select pg_temp.refused($q$update workspace_members set role = 'owner'$q$, array['42501'], 'the agent changing roles');
select pg_temp.refused(format($q$select create_project_guest_invite(%L, 'x@example.com', 'editor', 7, null)$q$, :P), array['42501'], 'the agent inviting');


-- Migration 0060: tickets, claims and the written introduction.
insert into insights (id, project_id, statement, origin, validation_status, ai_rationale)
values ('55555555-0000-0000-0000-000000000001', :P, 'No one trusts it', 'ai', 'suggested', 'why');
select pg_temp.refused(format($q$insert into insight_tickets (project_id, insight_id, tool, external_id, url, title, stage, created_by) values (%L, '55555555-0000-0000-0000-000000000001', 'linear', 'x', 'https://linear.app/x', 'x', 'todo', %L)$q$, :P, :OWNER),
  array['42501'], 'the agent recording a ticket');
insert into agent_run_steps (run_id, project_id, position, kind, engine) values (:R, :P, 9, 'review_tickets', 'You');
update agent_runs set options = '{"tickets": true}', claims = '[{"status": "open"}]' where id = :R;
select 'ok: a run holds its options, what its check found and a stop for tickets';
select pg_temp.as_user(:OWNER);
update insights set validation_status = 'accepted', reviewed_at = now(), reviewed_by = :OWNER,
  evidence_unavailable_reason = 'test';
select pg_temp.as_agent(:OWNER);
select pg_temp.refused($q$update insights set statement = '4 of 7 people do not trust it'$q$, array['42501'], 'the agent rewording an accepted insight');
select pg_temp.as_user(:OWNER);
insert into workspace_ai_settings (workspace_id, agent_spend_limit_usd) values (:'ws', 1)
  on conflict (workspace_id) do update set agent_spend_limit_usd = 1;
select pg_temp.refused($q$update workspace_ai_settings set agent_spend_limit_usd = 500$q$, array['23514'], 'a limit that is no limit');
select pg_temp.as_agent(:OWNER);
select pg_temp.refused($q$update workspace_ai_settings set agent_spend_limit_usd = 20$q$, array['42501'], 'the agent raising its own limit');

-- 5. Losing access, and ending --------------------------------------------------------------
select pg_temp.as_user(:OWNER);
reset role;
update workspace_members set role = 'viewer' where user_id = :MEMBER;
select pg_temp.as_agent(:MEMBER);
set role authenticated;
select pg_temp.refused(format('insert into observations (project_id, kind, content, origin, validation_status, ai_rationale) values (%L, ''pain_point'', ''x'', ''ai'', ''suggested'', ''w'')', :P),
  array['42501'], 'an agent whose person lost edit rights');
select pg_temp.as_user(:OWNER);
update agent_runs set status = 'stopped', finished_at = now();
select pg_temp.refused($q$update agent_runs set status = 'working', finished_at = null$q$, array['23514'], 'restarting a stopped run');
insert into agent_runs (project_id, study_id, goal, started_by) values (:P, :S, 'prepare_findings', :OWNER);
select 'ok: a new run can start once the old one ended';

-- 6. A quote that pushes back is no support (0060) --------------------------------------------
reset role;
set session_replication_role = replica; -- the rows below are only read by the function
insert into research_sources (id, project_id, study_id, title, source_type, input_method, content_text)
values ('66666666-0000-0000-0000-000000000030', :P, :S, 'Trust interview', 'interview_transcript', 'paste', 'x');
insert into evidence (id, project_id, source_id, content, evidence_type, origin, validation_status)
select ('66666666-0000-0000-0000-00000000000' || n)::uuid, :P, '66666666-0000-0000-0000-000000000030',
  'Quote ' || n, 'quote', 'human', 'accepted' from generate_series(1, 2) n;
insert into themes (id, project_id, name) values ('66666666-0000-0000-0000-000000000010', :P, 'Trust');
insert into insight_themes (project_id, insight_id, theme_id)
values (:P, '55555555-0000-0000-0000-000000000001', '66666666-0000-0000-0000-000000000010');
insert into observations (id, project_id, kind, content)
values ('66666666-0000-0000-0000-000000000020', :P, 'pain_point', 'Trust');
insert into theme_observations (project_id, theme_id, observation_id, validation_status)
values (:P, '66666666-0000-0000-0000-000000000010', '66666666-0000-0000-0000-000000000020', 'accepted');
insert into evidence_links (project_id, evidence_id, observation_id, insight_id, stance, validation_status) values
  (:P, '66666666-0000-0000-0000-000000000001', '66666666-0000-0000-0000-000000000020', null, 'supports', 'accepted'),
  (:P, '66666666-0000-0000-0000-000000000002', '66666666-0000-0000-0000-000000000020', null, 'supports', 'accepted'),
  (:P, '66666666-0000-0000-0000-000000000002', null, '55555555-0000-0000-0000-000000000001', 'contradicts', 'accepted');
set session_replication_role = origin;
select set_config('test.support', findings_insight_support(:P, '55555555-0000-0000-0000-000000000001')::text, false);
do $$ begin
  if (current_setting('test.support')::jsonb->>'quotes')::int <> 1
     or (current_setting('test.support')::jsonb->>'contradicting')::int <> 1 then
    raise exception 'a quote that pushes back counted as support: %', current_setting('test.support');
  end if;
end $$;
select 'ok: a quote that pushes back is counted once, as pushing back';
