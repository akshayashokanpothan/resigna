-- Phase 3 test: ai_eligible_evidence(), source segments, AI settings RLS,
-- ai_runs foreign keys, background job idempotency, evidence_usage().
-- Every check prints ok; any failed check raises and stops the run.
\set ON_ERROR_STOP 1
insert into auth.users (id, email) values
  ('aaaaaaaa-0000-0000-0000-000000000001','owner@example.com'),
  ('bbbbbbbb-0000-0000-0000-000000000002','outsider@example.com');
select set_config('request.jwt.claim.sub','aaaaaaaa-0000-0000-0000-000000000001',false);
set role authenticated;
\set P1 '''11111111-0000-0000-0000-000000000001'''
\set P2 '''22222222-0000-0000-0000-000000000002'''
\set S1 '''51000000-0000-0000-0000-000000000001'''
insert into projects (id, workspace_id, name) select :P1, w.id, 'Booking' from workspaces w where owner_id = auth.uid();
insert into projects (id, workspace_id, name) select :P2, w.id, 'Other' from workspaces w where owner_id = auth.uid();
insert into studies (id, project_id, title) values (:S1, :P1, 'Booking interviews');
insert into participants (id, project_id, label, consent_status, consent_recorded_at) values
  ('5a000000-0000-0000-0000-000000000001', :P1, 'P01', 'granted', now()),
  ('5a000000-0000-0000-0000-000000000002', :P1, 'P02', 'limited', now()),
  ('5a000000-0000-0000-0000-000000000003', :P1, 'P03', 'withdrawn', now());
insert into participants (id, project_id, label) values ('5a000000-0000-0000-0000-000000000004', :P1, 'P04');

-- One source per participant, plus a sensitive one with no participant.
insert into research_sources (id, project_id, study_id, participant_id, title, source_type, input_method, content_text, status)
select ('50000000-0000-0000-0000-00000000000' || n)::uuid, :P1, :S1,
       case when n <= 4 then ('5a000000-0000-0000-0000-00000000000' || n)::uuid end,
       'Interview ' || n, 'interview_transcript', 'paste', 'Interviewer: Hi. P0' || n || ': I called again.', 'ready'
from generate_series(1, 5) n;
update research_sources set is_sensitive = true where id = '50000000-0000-0000-0000-000000000005';

insert into evidence (id, project_id, source_id, content, start_offset, end_offset)
select ('e0000000-0000-0000-0000-00000000000' || n)::uuid, :P1, ('50000000-0000-0000-0000-00000000000' || n)::uuid,
       'I called again.', 22, 37
from generate_series(1, 5) n;

-- Default: granted only (P01); limited, pending (0013), withdrawn and sensitive left out.
do $$ begin
  if (select array_agg(participant_label order by participant_label) from ai_eligible_evidence('11111111-0000-0000-0000-000000000001'))
     is distinct from array['P01'] then raise exception 'default eligibility wrong'; end if;
end $$;
select 'ok: default excludes limited, pending, withdrawn, sensitive';

update studies set ai_include_limited_consent = true, ai_include_sensitive_sources = true where id = :S1;
do $$ begin
  if (select count(*) from ai_eligible_evidence('11111111-0000-0000-0000-000000000001')) <> 4 then raise exception 'switches wrong'; end if;
  if exists (select 1 from ai_eligible_evidence('11111111-0000-0000-0000-000000000001') where participant_label = 'P03') then raise exception 'withdrawn leaked'; end if;
end $$;
select 'ok: study switches include limited and sensitive, withdrawn never';

-- Rejected evidence and non-ready sources are excluded.
update evidence set validation_status = 'rejected' where id = 'e0000000-0000-0000-0000-000000000001';
do $$ begin
  if exists (select 1 from ai_eligible_evidence('11111111-0000-0000-0000-000000000001') where participant_label = 'P01') then raise exception 'rejected leaked'; end if;
end $$;
select 'ok: rejected evidence excluded';

-- Segments must lie inside the source text.
insert into source_segments (project_id, source_id, ordinal, kind, start_offset, end_offset, speaker)
values (:P1, '50000000-0000-0000-0000-000000000004', 0, 'turn', 0, 16, 'Interviewer'),
       (:P1, '50000000-0000-0000-0000-000000000004', 1, 'turn', 17, 37, 'P04');
do $$ begin
  begin
    insert into source_segments (project_id, source_id, ordinal, kind, start_offset, end_offset)
    values ('11111111-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000004', 2, 'turn', 30, 999);
    raise exception 'segment past end accepted';
  exception when check_violation then null; end;
end $$;
select 'ok: segment outside the text rejected';

-- Speaker mapping: a researcher can't also be a participant.
insert into source_speakers (project_id, source_id, speaker, participant_id) values (:P1, '50000000-0000-0000-0000-000000000004', 'P04', '5a000000-0000-0000-0000-000000000004');
do $$ begin
  begin
    insert into source_speakers (project_id, source_id, speaker, participant_id, is_researcher)
    values ('11111111-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000004', 'Interviewer', '5a000000-0000-0000-0000-000000000004', true);
    raise exception 'researcher+participant accepted';
  exception when check_violation then null; end;
end $$;
select 'ok: speaker mapping rules';

-- ai_runs: workspace filled from the project; ai_run_id must be in the same project.
insert into ai_runs (id, project_id, workspace_id, task, task_version, provider, model, input_evidence_ids)
select 'a1000000-0000-0000-0000-000000000001', :P1, gen_random_uuid(), 'extract-observations', 1, 'fake', 'fake-1', '{e0000000-0000-0000-0000-000000000002}';
do $$ begin
  if (select r.workspace_id from ai_runs r where r.id = 'a1000000-0000-0000-0000-000000000001')
     <> (select p.workspace_id from projects p where p.id = '11111111-0000-0000-0000-000000000001') then raise exception 'workspace not set'; end if;
end $$;
insert into observations (project_id, content, origin, validation_status, ai_rationale, ai_run_id)
values (:P1, 'Patients re-check bookings', 'ai', 'suggested', 'Called again', 'a1000000-0000-0000-0000-000000000001');
do $$ begin
  begin
    insert into observations (project_id, content, origin, validation_status, ai_rationale, ai_run_id)
    values ('22222222-0000-0000-0000-000000000002', 'x', 'ai', 'suggested', 'x', 'a1000000-0000-0000-0000-000000000001');
    raise exception 'cross-project ai_run_id accepted';
  exception when foreign_key_violation then null; end;
end $$;
select 'ok: ai_run foreign key is project-scoped';

-- Spend this month.
update ai_runs set status = 'succeeded', started_at = now(), finished_at = now(), cost_usd = 0.012345 where id = 'a1000000-0000-0000-0000-000000000001';
do $$ begin
  if workspace_ai_spend_this_month((select workspace_id from projects where id = '11111111-0000-0000-0000-000000000001')) <> 0.012345 then raise exception 'spend wrong'; end if;
end $$;
select 'ok: monthly spend';

-- One active extraction per source.
insert into background_jobs (project_id, kind, source_id) values (:P1, 'extract_source', '50000000-0000-0000-0000-000000000004');
do $$ begin
  begin
    insert into background_jobs (project_id, kind, source_id) values ('11111111-0000-0000-0000-000000000001', 'extract_source', '50000000-0000-0000-0000-000000000004');
    raise exception 'second active extraction accepted';
  exception when unique_violation then null; end;
end $$;
select 'ok: one active extraction per source';

-- External ids are unique per project and all-or-nothing.
update research_sources set external_provider = 'google_meet', external_id = 'conf-1', imported_at = now() where id = '50000000-0000-0000-0000-000000000001';
do $$ begin
  begin
    update research_sources set external_provider = 'google_meet', external_id = 'conf-1', imported_at = now() where id = '50000000-0000-0000-0000-000000000002';
    raise exception 'duplicate import accepted';
  exception when unique_violation then null; end;
  begin
    update research_sources set external_provider = 'zoom' where id = '50000000-0000-0000-0000-000000000003';
    raise exception 'partial external fields accepted';
  exception when check_violation then null; end;
end $$;
select 'ok: external source fields';

-- AI settings: owner can turn AI on; outsider sees nothing and can't write.
insert into workspace_ai_settings (workspace_id, ai_enabled, enabled_at) select workspace_id, true, now() from projects where id = :P1;
select set_config('request.jwt.claim.sub','bbbbbbbb-0000-0000-0000-000000000002',false);
do $$ begin
  if exists (select 1 from workspace_ai_settings) then raise exception 'outsider can read settings'; end if;
  if exists (select 1 from ai_eligible_evidence('11111111-0000-0000-0000-000000000001')) then raise exception 'outsider reads evidence'; end if;
  if exists (select 1 from ai_runs) then raise exception 'outsider reads runs'; end if;
end $$;
select 'ok: outsider sees no settings, evidence or runs';
select set_config('request.jwt.claim.sub','aaaaaaaa-0000-0000-0000-000000000001',false);

-- evidence_usage: observation and the theme that groups it.
insert into observations (id, project_id, content) values ('0b000000-0000-0000-0000-000000000001', :P1, 'Unsure booking is confirmed');
insert into evidence_links (project_id, evidence_id, observation_id) values (:P1, 'e0000000-0000-0000-0000-000000000004', '0b000000-0000-0000-0000-000000000001');
insert into themes (id, project_id, name) values ('7e000000-0000-0000-0000-000000000001', :P1, 'Reassurance');
insert into theme_observations (theme_id, observation_id, project_id) values ('7e000000-0000-0000-0000-000000000001', '0b000000-0000-0000-0000-000000000001', :P1);
do $$ begin
  if (select array_agg(target_type || ':' || via order by target_type) from evidence_usage('e0000000-0000-0000-0000-000000000004'))
     is distinct from array['observation:direct','theme:observation'] then raise exception 'usage wrong'; end if;
end $$;
select 'ok: evidence_usage';

-- Deleting a run keeps what it produced.
delete from ai_runs where id = 'a1000000-0000-0000-0000-000000000001';
do $$ begin
  if not exists (select 1 from observations where content = 'Patients re-check bookings' and ai_run_id is null) then raise exception 'run delete lost output'; end if;
end $$;
select 'ok: deleting a run keeps its output';
select 'ALL PHASE 3 CHECKS PASSED';
