-- Survey import test (migration 0037): one atomic import, consent as a required
-- choice carried by a group participant, evidence anchored to the text, roles.
\set ON_ERROR_STOP 1
insert into auth.users (id, email) values
  ('aaaaaaaa-0000-0000-0000-000000000001','owner@example.com'),
  ('cccccccc-0000-0000-0000-000000000003','viewer@example.com');
create function pg_temp.as_user(p text) returns void language sql as $$
  select set_config('request.jwt.claim.sub', p, false) $$;
\set OWNER '''aaaaaaaa-0000-0000-0000-000000000001'''
\set VIEWER '''cccccccc-0000-0000-0000-000000000003'''
\set P1 '''11111111-0000-0000-0000-000000000001'''
\set S1 '''51000000-0000-0000-0000-000000000001'''

select pg_temp.as_user(:OWNER);
set role authenticated;
select id as ws from workspaces where owner_id = auth.uid() \gset
insert into projects (id, workspace_id, name) values (:P1, :'ws', 'Onboarding');
insert into studies (id, project_id, title) values (:S1, :P1, 'Onboarding survey');
select set_config('my.p1', :P1, false), set_config('my.s1', :S1, false);

-- Text: "Q1. Hardest part?\nR-001: Too many steps\nR-002: Pricing unclear\n"
-- code points: "Too many steps" starts at index of that substring.
create temp table args as select
  E'Q1. Hardest part?\nR-001: Too many steps\nR-002: Pricing unclear\n'::text as txt;
select position('Too many steps' in txt) - 1 as a1, position('Pricing unclear' in txt) - 1 as a2 from args \gset

select import_survey(:P1, :S1, 'Onboarding survey', 'granted',
  (select txt from args),
  '[{"ordinal":0,"question":"Hardest part?","kind":"open"},{"ordinal":1,"question":"Plan","kind":"choice"}]',
  '[{"row":1,"code":"R-001","answers":{"0":"Too many steps","1":"Free"},"idHash":"h1"},{"row":2,"code":"R-002","answers":{"0":"Pricing unclear","1":"Pro"},"idHash":"h2"}]',
  jsonb_build_array(
    jsonb_build_object('content','Too many steps','start',:a1,'end',:a1 + 14,'speaker','R-001'),
    jsonb_build_object('content','Pricing unclear','start',:a2,'end',:a2 + 15,'speaker','R-002'))
) as src \gset
select 'ok: an import writes the source, questions, responses and evidence';

do $$ begin
  if (select count(*) from research_sources where source_type = 'survey_response') <> 1 then raise exception 'one source'; end if;
  if (select count(*) from survey_questions) <> 2 then raise exception 'two questions'; end if;
  if (select count(*) from survey_responses) <> 2 then raise exception 'two responses'; end if;
  if (select count(*) from evidence where evidence_type = 'response' and origin = 'import') <> 2 then raise exception 'two evidence rows'; end if;
  if (select consent_status from participants where label = 'Survey: Onboarding survey') <> 'granted' then raise exception 'granted'; end if;
  if (select count(*) from study_participants) <> 1 then raise exception 'linked to the study'; end if;
end $$;
select 'ok: consent group is granted and linked to the study';

-- Evidence follows consent like any quote: ai_eligible_evidence sees granted, not withdrawn.
do $$ begin
  if (select count(*) from ai_eligible_evidence(current_setting('my.p1')::uuid)) <> 2 then raise exception 'granted answers reach AI'; end if;
end $$;

-- Not granted: stored as withdrawn and hidden from AI.
select import_survey(:P1, :S1, 'Onboarding survey', 'not_granted',
  (select txt from args),
  '[{"ordinal":0,"question":"Hardest part?","kind":"open"}]',
  '[{"row":1,"code":"R-001","answers":{"0":"Too many steps"}}]',
  jsonb_build_array(jsonb_build_object('content','Too many steps','start',:a1,'end',:a1 + 14,'speaker','R-001'))
) as src2 \gset
do $$ begin
  if (select consent_status from participants where label = 'Survey: Onboarding survey (2)') <> 'withdrawn' then raise exception 'not granted is withdrawn, and the label is unique'; end if;
  if (select count(*) from ai_eligible_evidence(current_setting('my.p1')::uuid)) <> 2 then raise exception 'withdrawn answers stay out of AI'; end if;
end $$;
select 'ok: not granted is withdrawn and stays out of AI';

-- Consent is required and validated; a wrong offset fails the whole import.
do $$ begin
  begin
    perform import_survey(current_setting('my.p1')::uuid, current_setting('my.s1')::uuid, 'x', 'maybe', 'a', '[{"ordinal":0,"question":"q","kind":"open"}]', '[{"row":1,"code":"R-1","answers":{}}]', '[]');
    raise exception 'consent must be chosen';
  exception when check_violation then null; end;
  begin
    perform import_survey(current_setting('my.p1')::uuid, current_setting('my.s1')::uuid, 'Broken', 'granted', 'abc def', '[{"ordinal":0,"question":"q","kind":"open"}]', '[{"row":1,"code":"R-1","answers":{}}]',
      '[{"content":"zzz","start":0,"end":3,"speaker":"R-1"}]');
    raise exception 'a bad offset must fail';
  exception when check_violation then null; end;
  if exists (select 1 from research_sources where title = 'Broken') or exists (select 1 from participants where label like 'Survey: Broken%') then
    raise exception 'a failed import must leave nothing behind';
  end if;
end $$;
select 'ok: consent is required and a failed import leaves nothing behind';

-- A viewer cannot import.
select pg_temp.as_user(:VIEWER);
reset role;
insert into workspace_members (workspace_id, user_id, role) values (:'ws', 'cccccccc-0000-0000-0000-000000000003', 'viewer');
set role authenticated;
do $$ begin
  begin
    perform import_survey(current_setting('my.p1')::uuid, current_setting('my.s1')::uuid, 'Nope', 'granted', 'abc',
      '[{"ordinal":0,"question":"q","kind":"open"}]', '[{"row":1,"code":"R-1","answers":{}}]', '[]');
    raise exception 'viewer must not import';
  exception when insufficient_privilege then null; when others then
    if sqlstate not in ('42501') then raise; end if;
  end;
  if (select count(*) from survey_responses) = 0 then raise exception 'viewer can read responses'; end if;
end $$;
select 'ok: a viewer reads responses but cannot import';

-- Deleting the source removes questions, responses and evidence.
select pg_temp.as_user(:OWNER);
select set_config('my.src', :'src', false);
delete from research_sources where id = :'src';
do $$ begin
  if exists (select 1 from survey_questions where source_id = current_setting('my.src')::uuid) then raise exception 'questions left'; end if;
  if exists (select 1 from survey_responses where source_id = current_setting('my.src')::uuid) then raise exception 'responses left'; end if;
  if exists (select 1 from evidence where source_id = current_setting('my.src')::uuid) then raise exception 'evidence left'; end if;
end $$;
select 'ok: deleting the source removes the survey with it';
