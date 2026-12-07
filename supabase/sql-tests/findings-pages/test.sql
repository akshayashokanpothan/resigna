-- Findings pages test (migration 0038): accepted-only blocks, publish gate, public
-- link (token hash, passcode, lock, revoke, expiry), consent read live, roles, stats.
-- Every check prints ok; any failed check raises and stops the run.
\set ON_ERROR_STOP 1
insert into auth.users (id, email) values
  ('aaaaaaaa-0000-0000-0000-000000000001','owner@example.com'),
  ('cccccccc-0000-0000-0000-000000000003','viewer@example.com'),
  ('eeeeeeee-0000-0000-0000-000000000005','stranger@example.com');
create function pg_temp.as_user(p text) returns void language sql as $$
  select set_config('request.jwt.claim.sub', p, false) $$;
\set OWNER '''aaaaaaaa-0000-0000-0000-000000000001'''
\set VIEWER '''cccccccc-0000-0000-0000-000000000003'''
\set STRANGER '''eeeeeeee-0000-0000-0000-000000000005'''
\set P1 '''11111111-0000-0000-0000-000000000001'''
\set S1 '''51000000-0000-0000-0000-000000000001'''
\set PG1 '''f1000000-0000-0000-0000-000000000001'''

select pg_temp.as_user(:OWNER);
set role authenticated;
select id as ws from workspaces where owner_id = auth.uid() \gset
insert into projects (id, workspace_id, name) values (:P1, :'ws', 'Booking');
insert into studies (id, project_id, title) values (:S1, :P1, 'Booking interviews');
insert into participants (id, project_id, label, consent_status, consent_recorded_at) values
  ('5a000000-0000-0000-0000-000000000001', :P1, 'P01', 'granted', now()),
  ('5a000000-0000-0000-0000-000000000002', :P1, 'P02', 'withdrawn', now());
insert into research_sources (id, project_id, study_id, participant_id, title, source_type, input_method, content_text, status, is_sensitive) values
  ('50000000-0000-0000-0000-000000000001', :P1, :S1, '5a000000-0000-0000-0000-000000000001', 'Interview one', 'interview_transcript', 'paste', 'P01: Granted quote here.', 'ready', false),
  ('50000000-0000-0000-0000-000000000002', :P1, :S1, '5a000000-0000-0000-0000-000000000002', 'Interview two', 'interview_transcript', 'paste', 'P02: Withdrawn quote here.', 'ready', false);
insert into evidence (id, project_id, source_id, content, start_offset, end_offset) values
  ('e0000000-0000-0000-0000-000000000001', :P1, '50000000-0000-0000-0000-000000000001', 'Granted quote here.', 5, 24),
  ('e0000000-0000-0000-0000-000000000002', :P1, '50000000-0000-0000-0000-000000000002', 'Withdrawn quote here.', 5, 26);
insert into insights (id, project_id, statement) values
  ('15000000-0000-0000-0000-000000000001', :P1, 'People rebook when it is easy'),
  ('15000000-0000-0000-0000-000000000002', :P1, 'A draft insight');
insert into evidence_links (project_id, evidence_id, insight_id) values
  (:P1, 'e0000000-0000-0000-0000-000000000001', '15000000-0000-0000-0000-000000000001'),
  (:P1, 'e0000000-0000-0000-0000-000000000002', '15000000-0000-0000-0000-000000000001');
update insights set validation_status = 'accepted' where id = '15000000-0000-0000-0000-000000000001';
insert into opportunities (id, project_id, title) values ('0a000000-0000-0000-0000-000000000001', :P1, 'Make rebooking one tap');
insert into decisions (id, project_id, title, rationale, status, decided_at) values
  ('d0000000-0000-0000-0000-000000000001', :P1, 'Ship one-tap rebook', 'Because evidence', 'accepted', now());
select 'ok: a project with an accepted insight, an opportunity and a decision';

select set_config('my.p1', :P1, false), set_config('my.pg1', :PG1, false);
-- Only accepted work can be added.
do $$ begin
  begin
    insert into findings_pages (project_id, title, draft_blocks) values
      (current_setting('my.p1')::uuid, 'Bad',
       '[{"id":"b1","kind":"insight","ref":"15000000-0000-0000-0000-000000000002"}]');
    raise exception 'a draft insight should be refused';
  exception when check_violation then null; end;
  begin
    insert into findings_pages (project_id, title, draft_blocks) values
      (current_setting('my.p1')::uuid, 'Bad',
       '[{"id":"b1","kind":"decision","ref":"d0000000-0000-0000-0000-000000000009"}]');
    raise exception 'a missing decision should be refused';
  exception when check_violation then null; end;
end $$;
select 'ok: drafts and unknown items cannot go on a page';

insert into findings_pages (id, project_id, title, intro, draft_blocks) values
  (:PG1, :P1, 'What we learned about booking', 'Short intro', '[
    {"id":"b1","kind":"heading","text":"Headline"},
    {"id":"b2","kind":"insight","ref":"15000000-0000-0000-0000-000000000001"},
    {"id":"b3","kind":"opportunity","ref":"0a000000-0000-0000-0000-000000000001"},
    {"id":"b4","kind":"decision","ref":"d0000000-0000-0000-0000-000000000001"},
    {"id":"b5","kind":"text","text":"Next steps"}
  ]');
select 'ok: an accepted page draft saves';

-- A draft is not shared: publish first.
do $$ begin
  begin
    perform create_findings_share(current_setting('my.pg1')::uuid);
    raise exception 'sharing an unpublished page should fail';
  exception when check_violation then null; end;
end $$;
select 'ok: an unpublished page cannot be shared';

select publish_findings_page(:PG1) is not null as published \gset
select create_findings_share(:PG1, null, 'letmein') as tok \gset
select 'ok: publish, then a link with a passcode is made';
do $$ begin
  if (select count(*) from findings_page_shares) <> 1 then raise exception 'one share row'; end if;
  if (select octet_length(token_hash) from findings_page_shares) <> 32 then raise exception 'sha256 only'; end if;
end $$;

-- Anyone with the link, no sign-in.
reset role;
select pg_temp.as_user('');
set role anon;
select findings_public(:'tok') as r1 \gset
select findings_public(:'tok', 'wrong') as r2 \gset
select findings_public(:'tok', 'letmein', 'visitor-hash-0001') as r3 \gset
select findings_public(:'tok', 'letmein', 'visitor-hash-0001') as r3b \gset
select findings_public(:'tok', 'letmein', 'visitor-hash-0002') as r3c \gset
reset role;
create temp table got as select :'r1'::jsonb as r1, :'r2'::jsonb as r2, :'r3'::jsonb as r3;
do $$
declare g record; p jsonb; ins jsonb;
begin
  select * into g from got;
  if g.r1->>'status' <> 'passcode_required' then raise exception 'wants passcode: %', g.r1; end if;
  if g.r1 ? 'page' then raise exception 'no page without the passcode'; end if;
  if g.r2->>'status' <> 'wrong_passcode' then raise exception 'wrong passcode: %', g.r2; end if;
  p := g.r3->'page';
  if g.r3->>'status' <> 'ok' then raise exception 'ok expected: %', g.r3; end if;
  if jsonb_array_length(p->'blocks') <> 5 then raise exception 'five blocks: %', p->'blocks'; end if;
  ins := p->'blocks'->1;
  if (ins->'support'->>'quotes')::int <> 1 then raise exception 'one shown quote: %', ins->'support'; end if;
  if (ins->'support'->>'totalSources')::int <> 2 then raise exception 'two sources in total'; end if;
  if ins->'support'->'items'->0->>'text' <> 'Granted quote here.' then raise exception 'granted quote shows'; end if;
  if ins->'support'->'items'->0->>'participant' <> 'P01' then raise exception 'code only'; end if;
  if p::text like '%Withdrawn quote%' then raise exception 'withdrawn quote must not show'; end if;
  if p::text like '%owner@example.com%' then raise exception 'no emails'; end if;
  if (select views from findings_page_stats) <> 3 then raise exception 'three views counted: %', (select views from findings_page_stats); end if;
  if (select uniques from findings_page_stats) <> 2 then raise exception 'two unique visitors'; end if;
end $$;
select 'ok: passcode, sanitized page, consent respected, views and uniques counted';

-- Consent withdrawn later: the quote leaves the live page at once.
select pg_temp.as_user(:OWNER);
set role authenticated;
update participants set consent_status = 'withdrawn', consent_recorded_at = now() where label = 'P01';
reset role;
set role anon;
select findings_public(:'tok', 'letmein') as r5 \gset
reset role;
create temp table got2 as select :'r5'::jsonb as r5;
do $$ declare ins jsonb := (select r5->'page'->'blocks'->1 from got2); begin
  if (ins->'support'->>'quotes')::int <> 0 then raise exception 'no quotes once consent is withdrawn: %', ins; end if;
  if jsonb_array_length(ins->'support'->'items') <> 0 then raise exception 'items empty'; end if;
end $$;
select 'ok: withdrawn consent hides a quote on the live public page';

-- A demoted insight leaves the page.
select pg_temp.as_user(:OWNER);
set role authenticated;
update insights set validation_status = 'rejected' where id = '15000000-0000-0000-0000-000000000001';
reset role;
set role anon;
select findings_public(:'tok', 'letmein') as r6 \gset
reset role;
create temp table got3 as select :'r6'::jsonb as r6;
do $$ begin
  if jsonb_array_length((select r6->'page'->'blocks' from got3)) <> 4 then raise exception 'insight should be gone'; end if;
end $$;
select 'ok: a rejected insight disappears from the page';

set role anon;
do $$ begin
  if public.findings_public('not-a-real-token-not-a-real-token-1234') is not null then raise exception 'unknown token must be not found'; end if;
end $$;
reset role;

-- Five wrong passcodes lock the link, even for the right passcode.
create table res (k text primary key, v jsonb);
grant all on res to anon, authenticated;
set role anon;
insert into res select 'x1', findings_public(:'tok', 'x1');
insert into res select 'x2', findings_public(:'tok', 'x2');
insert into res select 'x3', findings_public(:'tok', 'x3');
insert into res select 'x4', findings_public(:'tok', 'x4');
insert into res select 'x5', findings_public(:'tok', 'x5');
insert into res select 'right', findings_public(:'tok', 'letmein');
reset role;
do $$ begin
  if (select v->>'status' from res where k = 'x4') <> 'wrong_passcode' then raise exception 'x4'; end if;
  if (select v->>'status' from res where k = 'right') <> 'locked' then raise exception 'should be locked: %', (select v from res where k='right'); end if;
end $$;
-- Wait it out (move the lock into the past).
update findings_page_shares set locked_until = now() - interval '1 minute';
set role anon;
insert into res select 'after', findings_public(:'tok', 'letmein');
reset role;
do $$ begin
  if (select v->>'status' from res where k = 'after') <> 'ok' then raise exception 'unlocked after the wait'; end if;
end $$;
select 'ok: five wrong passcodes lock the link for a while';

-- Expand counts, only for blocks on the page.
set role anon;
select findings_record_expand(:'tok', 'b3');
select findings_record_expand(:'tok', 'b3');
select findings_record_expand(:'tok', 'not-a-block');
reset role;
do $$ begin
  if (select expands from findings_page_expands where block_id = 'b3') <> 2 then raise exception 'two expands'; end if;
  if (select count(*) from findings_page_expands) <> 1 then raise exception 'only real blocks count'; end if;
end $$;
select 'ok: expands are counted per block';

-- Roles: a viewer reads the published page but cannot write or preview the draft.
insert into workspace_members (workspace_id, user_id, role) values (:'ws', 'cccccccc-0000-0000-0000-000000000003', 'viewer');
select pg_temp.as_user(:VIEWER);
set role authenticated;
insert into res select 'viewer', findings_page_view(:PG1);
insert into res select 'viewerdraft', coalesce(findings_page_view(:PG1, true), 'null'::jsonb);
do $$ begin
  begin
    insert into findings_pages (project_id, title) values (current_setting('my.p1')::uuid, 'Nope');
    raise exception 'viewer must not create pages';
  exception when insufficient_privilege then null; end;
  begin
    perform create_findings_share(current_setting('my.pg1')::uuid);
    raise exception 'viewer must not share';
  exception when insufficient_privilege then null; end;
end $$;
select react_findings_block(:PG1, 'b3', 'helpful');
select react_findings_block(:PG1, 'b3', 'question');
reset role;
do $$ begin
  if (select v->>'title' from res where k = 'viewer') is null then raise exception 'viewer reads the published page'; end if;
  if (select v from res where k = 'viewerdraft') <> 'null'::jsonb then raise exception 'viewer cannot preview a draft'; end if;
  if (select count(*) from findings_page_reactions) <> 1 or (select kind from findings_page_reactions) <> 'question' then raise exception 'one reaction per person'; end if;
end $$;
select 'ok: a viewer reads and reacts but cannot write; one mark per person per block';

-- A stranger sees nothing.
select pg_temp.as_user(:STRANGER);
set role authenticated;
insert into res select 'stranger', coalesce(findings_page_view(:PG1), 'null'::jsonb);
reset role;
do $$ begin
  if (select v from res where k = 'stranger') <> 'null'::jsonb then raise exception 'stranger sees the page'; end if;
end $$;
select 'ok: someone outside the workspace gets nothing';

-- Revoke and expiry both answer "not found".
select pg_temp.as_user(:OWNER);
set role authenticated;
update findings_page_shares set revoked_at = now();
reset role;
set role anon;
insert into res select 'revoked', coalesce(findings_public(:'tok', 'letmein'), 'null'::jsonb);
reset role;
do $$ begin
  if (select v from res where k = 'revoked') <> 'null'::jsonb then raise exception 'revoked link must be not found'; end if;
end $$;
select 'ok: a revoked link is not found';

select pg_temp.as_user(:OWNER);
set role authenticated;
select create_findings_share(:PG1, now() + interval '1 day', null) as tok2 \gset
reset role;
update findings_page_shares set expires_at = now() - interval '1 second', created_at = now() - interval '2 days' where expires_at is not null;
set role anon;
insert into res select 'expired', coalesce(findings_public(:'tok2'), 'null'::jsonb);
reset role;
do $$ begin
  if (select v from res where k = 'expired') <> 'null'::jsonb then raise exception 'expired link must be not found'; end if;
end $$;
select 'ok: an expired link is not found';

-- Unpublishing turns every link off and the draft is private again.
select pg_temp.as_user(:OWNER);
set role authenticated;
select create_findings_share(:PG1, null, null) as tok3 \gset
select unpublish_findings_page(:PG1);
reset role;
set role anon;
insert into res select 'unpub', coalesce(findings_public(:'tok3'), 'null'::jsonb);
reset role;
do $$ begin
  if (select v from res where k = 'unpub') <> 'null'::jsonb then raise exception 'unpublished page must not show'; end if;
end $$;
select 'ok: unpublishing closes every link';

-- An anonymous caller cannot read the tables.
set role anon;
do $$ begin
  begin
    perform count(*) from findings_pages;
    raise exception 'anon should not read pages';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
select 'ok: anon reaches pages only through findings_public';
