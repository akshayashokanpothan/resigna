-- Phase 6b test: save_artifact_version() and artifact_claim_risks() (migration 0021).
-- Every check prints ok; any failed check raises and stops the run.
\set ON_ERROR_STOP 1
insert into auth.users (id, email) values
  ('aaaaaaaa-0000-0000-0000-000000000001','owner@example.com'),
  ('bbbbbbbb-0000-0000-0000-000000000002','outsider@example.com');
select set_config('request.jwt.claim.sub','aaaaaaaa-0000-0000-0000-000000000001',false);
set role authenticated;
\set P1 '''11111111-0000-0000-0000-000000000001'''
\set S1 '''51000000-0000-0000-0000-000000000001'''
\set A1 '''a1000000-0000-0000-0000-000000000001'''
insert into projects (id, workspace_id, name) select :P1, w.id, 'Booking' from workspaces w where owner_id = auth.uid();
insert into studies (id, project_id, title) values (:S1, :P1, 'Booking interviews');
insert into participants (id, project_id, label, consent_status, consent_recorded_at) values
  ('5a000000-0000-0000-0000-000000000001', :P1, 'P01', 'granted', now()),
  ('5a000000-0000-0000-0000-000000000003', :P1, 'P03', 'granted', now());
insert into research_sources (id, project_id, study_id, participant_id, title, source_type, input_method, content_text, status) values
  ('50000000-0000-0000-0000-000000000001', :P1, :S1, '5a000000-0000-0000-0000-000000000001', 'Interview 1', 'interview_transcript', 'paste', 'P01: I called again.', 'ready'),
  ('50000000-0000-0000-0000-000000000003', :P1, :S1, '5a000000-0000-0000-0000-000000000003', 'Interview 3', 'interview_transcript', 'paste', 'P03: I called again.', 'ready');
insert into evidence (id, project_id, source_id, content, start_offset, end_offset) values
  ('e0000000-0000-0000-0000-000000000001', :P1, '50000000-0000-0000-0000-000000000001', 'I called again.', 5, 20),
  ('e0000000-0000-0000-0000-000000000003', :P1, '50000000-0000-0000-0000-000000000003', 'I called again.', 5, 20);
update evidence set validation_status = 'accepted';
-- I1 rests on P01, I2 on P03 only, I3 will be dismissed.
insert into insights (id, project_id, statement) values
  ('15000000-0000-0000-0000-000000000001', :P1, 'One'),
  ('15000000-0000-0000-0000-000000000002', :P1, 'Two'),
  ('15000000-0000-0000-0000-000000000003', :P1, 'Three');
insert into evidence_links (project_id, evidence_id, insight_id) values
  (:P1, 'e0000000-0000-0000-0000-000000000001', '15000000-0000-0000-0000-000000000001'),
  (:P1, 'e0000000-0000-0000-0000-000000000003', '15000000-0000-0000-0000-000000000002'),
  (:P1, 'e0000000-0000-0000-0000-000000000001', '15000000-0000-0000-0000-000000000003');
update insights set validation_status = 'accepted';
insert into themes (id, project_id, name) values ('7e000000-0000-0000-0000-000000000001', :P1, 'Calling');

insert into artifacts (id, project_id, artifact_type, title) values (:A1, :P1, 'persona', 'The rebooker');

-- Version 1, with five citations.
select save_artifact_version(:A1, '{"kind":"persona","name":"The rebooker"}'::jsonb, '[
  {"claim_path":"/sections/goals/0","insight_id":"15000000-0000-0000-0000-000000000001"},
  {"claim_path":"/sections/painPoints/0","insight_id":"15000000-0000-0000-0000-000000000002","evidence_id":"e0000000-0000-0000-0000-000000000003"},
  {"claim_path":"/sections/needs/0","insight_id":"15000000-0000-0000-0000-000000000003"},
  {"claim_path":"/sections/behaviours/0","theme_id":"7e000000-0000-0000-0000-000000000001"},
  {"claim_path":"/sections/quotes/0","evidence_id":"e0000000-0000-0000-0000-000000000003"}
]'::jsonb, 'ai') as v1 \gset
do $$ begin
  if (select current_version_id from artifacts) is distinct from (select id from artifact_versions where version = 1) then
    raise exception 'current pointer not set';
  end if;
  if (select count(*) from artifact_citations) <> 5 then raise exception 'citations not saved'; end if;
  if (select created_by from artifact_versions) is distinct from auth.uid() then raise exception 'author not set'; end if;
end $$;
select 'ok: a save writes the version, its citations and the current pointer';

do $$ begin
  if exists (select 1 from artifact_claim_risks((select id from artifact_versions where version = 1))) then
    raise exception 'nothing should be at risk yet';
  end if;
end $$;
select 'ok: a version that rests on evidence has no risks';

-- Version 2 is a restore of version 1's content; numbers keep going up.
select save_artifact_version(:A1, (select content from artifact_versions where version = 1), '[]'::jsonb) as v2 \gset
do $$ begin
  if (select array_agg(version order by version) from artifact_versions) <> array[1, 2] then
    raise exception 'versions wrong';
  end if;
  if (select v.version from artifacts a join artifact_versions v on v.id = a.current_version_id) <> 2 then
    raise exception 'current should be 2';
  end if;
end $$;
select 'ok: the next save is version 2 and becomes current';

-- Versions can't be edited.
do $$ begin
  begin
    update artifact_versions set content = '{}'::jsonb where version = 1;
    raise exception 'update should have failed';
  exception when check_violation then null;
  end;
end $$;
select 'ok: versions are append-only';

-- A citation with no target is refused.
do $$ begin
  begin
    perform save_artifact_version('a1000000-0000-0000-0000-000000000001', '{}'::jsonb, '[{"claim_path":"/x"}]'::jsonb);
    raise exception 'save should have failed';
  exception when check_violation then null;
  end;
  if (select count(*) from artifact_versions) <> 2 then raise exception 'failed save left a version'; end if;
end $$;
select 'ok: a citation must cite something, and a failed save leaves nothing behind';

-- P03 withdraws; insight Three is dismissed; the theme is deleted.
update participants set consent_status = 'withdrawn' where label = 'P03';
update insights set validation_status = 'rejected' where id = '15000000-0000-0000-0000-000000000003';
delete from themes where id = '7e000000-0000-0000-0000-000000000001';
do $$ begin
  if (select array_agg(claim_path || ':' || reason order by claim_path)
      from artifact_claim_risks((select id from artifact_versions where version = 1)))
     is distinct from array[
       '/sections/behaviours/0:deleted',
       '/sections/needs/0:rejected',
       '/sections/painPoints/0:consent_withdrawn',
       '/sections/quotes/0:consent_withdrawn'] then
    raise exception 'risks wrong: %', (select array_agg(claim_path || ':' || reason)
      from artifact_claim_risks((select id from artifact_versions where version = 1)));
  end if;
end $$;
select 'ok: deleted, dismissed and withdrawn citations are flagged';

-- An insight cited alone loses its evidence when its only quote is withdrawn.
select save_artifact_version(:A1, '{}'::jsonb, '[{"claim_path":"/sections/needs/0","insight_id":"15000000-0000-0000-0000-000000000002"}]'::jsonb) as v3 \gset
do $$ begin
  if (select array_agg(reason) from artifact_claim_risks((select id from artifact_versions where version = 3)))
     is distinct from array['no_evidence'] then
    raise exception 'no_evidence not flagged';
  end if;
end $$;
select 'ok: an insight with no evidence left is flagged';

-- Someone outside the workspace sees nothing and can't save.
select set_config('request.jwt.claim.sub','bbbbbbbb-0000-0000-0000-000000000002',false);
do $$ begin
  if exists (select 1 from artifact_claim_risks((select id from artifact_versions where version = 1))) then
    raise exception 'outsider sees risks';
  end if;
  begin
    perform save_artifact_version('a1000000-0000-0000-0000-000000000001', '{}'::jsonb);
    raise exception 'outsider saved';
  exception when no_data_found then null;
  end;
end $$;
select 'ok: outsiders see and save nothing';
