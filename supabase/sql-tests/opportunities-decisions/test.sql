-- Phase 6a test: insight_support_risks() (migration 0020), and the 0009
-- rules opportunities and decisions rely on.
-- Every check prints ok; any failed check raises and stops the run.
\set ON_ERROR_STOP 1
insert into auth.users (id, email) values
  ('aaaaaaaa-0000-0000-0000-000000000001','owner@example.com'),
  ('bbbbbbbb-0000-0000-0000-000000000002','outsider@example.com');
select set_config('request.jwt.claim.sub','aaaaaaaa-0000-0000-0000-000000000001',false);
set role authenticated;
\set P1 '''11111111-0000-0000-0000-000000000001'''
\set S1 '''51000000-0000-0000-0000-000000000001'''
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

-- I1 rests on P01, I2 on P03 only, I3 on P01 (rejected later), I4 unsupported, I5 has a written reason.
insert into insights (id, project_id, statement) values
  ('15000000-0000-0000-0000-000000000001', :P1, 'One'),
  ('15000000-0000-0000-0000-000000000002', :P1, 'Two'),
  ('15000000-0000-0000-0000-000000000003', :P1, 'Three'),
  ('15000000-0000-0000-0000-000000000004', :P1, 'Four');
insert into insights (id, project_id, statement, evidence_unavailable_reason) values
  ('15000000-0000-0000-0000-000000000005', :P1, 'Five', 'Stakeholder workshop, not recorded');
insert into evidence_links (project_id, evidence_id, insight_id) values
  (:P1, 'e0000000-0000-0000-0000-000000000001', '15000000-0000-0000-0000-000000000001'),
  (:P1, 'e0000000-0000-0000-0000-000000000003', '15000000-0000-0000-0000-000000000002'),
  (:P1, 'e0000000-0000-0000-0000-000000000001', '15000000-0000-0000-0000-000000000003');
update insights set validation_status = 'accepted'
  where id in ('15000000-0000-0000-0000-000000000001','15000000-0000-0000-0000-000000000002',
               '15000000-0000-0000-0000-000000000003','15000000-0000-0000-0000-000000000005');

insert into opportunities (id, project_id, kind, title, priority) values
  ('0e000000-0000-0000-0000-000000000001', :P1, 'how_might_we', 'How might we confirm bookings?', 'now');
insert into opportunities (id, project_id, kind, title, origin, validation_status, ai_rationale) values
  ('0e000000-0000-0000-0000-000000000002', :P1, 'how_might_we', 'Dismissed idea', 'ai', 'rejected', 'From insight Four');
insert into opportunity_insights (opportunity_id, insight_id, project_id) values
  ('0e000000-0000-0000-0000-000000000001', '15000000-0000-0000-0000-000000000001', :P1),
  ('0e000000-0000-0000-0000-000000000001', '15000000-0000-0000-0000-000000000002', :P1),
  ('0e000000-0000-0000-0000-000000000002', '15000000-0000-0000-0000-000000000004', :P1);
insert into decisions (id, project_id, title) values
  ('de000000-0000-0000-0000-000000000001', :P1, 'Send a confirmation text');
insert into decision_insights (decision_id, insight_id, project_id) values
  ('de000000-0000-0000-0000-000000000001', '15000000-0000-0000-0000-000000000003', :P1),
  ('de000000-0000-0000-0000-000000000001', '15000000-0000-0000-0000-000000000005', :P1);
insert into decision_opportunities (decision_id, opportunity_id, project_id) values
  ('de000000-0000-0000-0000-000000000001', '0e000000-0000-0000-0000-000000000001', :P1);

do $$ begin
  if exists (select 1 from insight_support_risks('11111111-0000-0000-0000-000000000001')) then
    raise exception 'nothing should be at risk yet';
  end if;
end $$;
select 'ok: supported, reasoned and unused insights are not at risk';

-- P03 withdraws consent; insight Three is dismissed.
update participants set consent_status = 'withdrawn' where label = 'P03';
update insights set validation_status = 'rejected' where id = '15000000-0000-0000-0000-000000000003';
do $$ begin
  if (select array_agg(statement || ':' || reason order by statement)
      from insight_support_risks('11111111-0000-0000-0000-000000000001') r
      join insights i on i.id = r.insight_id)
     is distinct from array['Three:rejected', 'Two:no_evidence'] then
    raise exception 'risks wrong: %', (select array_agg(reason) from insight_support_risks('11111111-0000-0000-0000-000000000001'));
  end if;
end $$;
select 'ok: withdrawn consent and dismissed insights are flagged';

-- Evidence through a theme still counts.
insert into observations (id, project_id, kind, content) values ('0b000000-0000-0000-0000-000000000001', :P1, 'pain_point', 'Calls again');
insert into evidence_links (project_id, evidence_id, observation_id) values (:P1, 'e0000000-0000-0000-0000-000000000001', '0b000000-0000-0000-0000-000000000001');
insert into themes (id, project_id, name) values ('7e000000-0000-0000-0000-000000000001', :P1, 'Calling');
insert into theme_observations (theme_id, observation_id, project_id) values ('7e000000-0000-0000-0000-000000000001', '0b000000-0000-0000-0000-000000000001', :P1);
insert into insight_themes (insight_id, theme_id, project_id) values ('15000000-0000-0000-0000-000000000002', '7e000000-0000-0000-0000-000000000001', :P1);
do $$ begin
  if exists (select 1 from insight_support_risks('11111111-0000-0000-0000-000000000001') where reason = 'no_evidence') then
    raise exception 'theme evidence not counted';
  end if;
end $$;
select 'ok: evidence through an accepted theme counts';

-- 0009 rules: accepted decisions need a time; superseded needs a successor.
do $$ begin
  begin
    update decisions set status = 'accepted' where id = 'de000000-0000-0000-0000-000000000001';
    raise exception 'accepted without decided_at';
  exception when check_violation then null; end;
  begin
    update decisions set status = 'superseded' where id = 'de000000-0000-0000-0000-000000000001';
    raise exception 'superseded without successor';
  exception when check_violation then null; end;
end $$;
select 'ok: decision status rules hold';

-- Another user sees nothing.
select set_config('request.jwt.claim.sub','bbbbbbbb-0000-0000-0000-000000000002',false);
select count(*) as leaked from insight_support_risks(:P1) \gset
\if :leaked
  do $$ begin raise exception 'outsider sees risks'; end $$;
\endif
select count(*) as seen from decisions \gset
\if :seen
  do $$ begin raise exception 'outsider sees decisions'; end $$;
\endif
select 'ok: RLS hides other workspaces';
