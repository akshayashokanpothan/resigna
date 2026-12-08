-- Phase 4a test: ai_eligible_segments(), pending consent, personal-data flags,
-- AI-suggested evidence review rules, AI tags, suggestion counts.
-- Every check prints ok; any failed check raises and stops the run.
\set ON_ERROR_STOP 1
insert into auth.users (id, email) values
  ('aaaaaaaa-0000-0000-0000-000000000001','owner@example.com'),
  ('bbbbbbbb-0000-0000-0000-000000000002','outsider@example.com');
select set_config('request.jwt.claim.sub','aaaaaaaa-0000-0000-0000-000000000001',false);
set role authenticated;
\set P1 '''11111111-0000-0000-0000-000000000001'''
\set S1 '''51000000-0000-0000-0000-000000000001'''
\set SRC '''50000000-0000-0000-0000-000000000001'''
insert into projects (id, workspace_id, name) select :P1, w.id, 'Booking' from workspaces w where owner_id = auth.uid();
insert into studies (id, project_id, title) values (:S1, :P1, 'Booking interviews');
insert into participants (id, project_id, label, consent_status, consent_recorded_at) values
  ('5a000000-0000-0000-0000-000000000001', :P1, 'P01', 'granted', now()),
  ('5a000000-0000-0000-0000-000000000003', :P1, 'P03', 'withdrawn', now());
insert into participants (id, project_id, label) values ('5a000000-0000-0000-0000-000000000004', :P1, 'P04');

-- A group session: interviewer, P01 (granted), P03 (withdrawn).
--            0         1         2         3         4         5
--            012345678901234567890123456789012345678901234567890123456789
insert into research_sources (id, project_id, study_id, participant_id, title, source_type, input_method, content_text, status)
values (:SRC, :P1, :S1, '5a000000-0000-0000-0000-000000000001', 'Group', 'interview_transcript', 'paste',
        'Mod: How? A: I call jane@x.io daily. B: I never book online.', 'ready');
insert into source_segments (project_id, source_id, ordinal, kind, start_offset, end_offset, speaker) values
  (:P1, :SRC, 0, 'turn', 0, 9, 'Mod'),
  (:P1, :SRC, 1, 'turn', 10, 36, 'A'),
  (:P1, :SRC, 2, 'turn', 37, 60, 'B');
insert into source_speakers (project_id, source_id, speaker, participant_id, is_researcher) values
  (:P1, :SRC, 'Mod', null, true),
  (:P1, :SRC, 'A', '5a000000-0000-0000-0000-000000000001', false),
  (:P1, :SRC, 'B', '5a000000-0000-0000-0000-000000000003', false);

do $$ begin
  if (select array_agg(speaker order by ordinal) from ai_eligible_segments('50000000-0000-0000-0000-000000000001'))
     is distinct from array['Mod','A'] then raise exception 'withdrawn speaker not excluded'; end if;
  if (select content from ai_eligible_segments('50000000-0000-0000-0000-000000000001') where speaker = 'A')
     <> 'A: I call jane@x.io daily.' then raise exception 'segment text wrong'; end if;
  if (select participant_label from ai_eligible_segments('50000000-0000-0000-0000-000000000001') where speaker = 'Mod') is not null
     or not (select is_researcher from ai_eligible_segments('50000000-0000-0000-0000-000000000001') where speaker = 'Mod')
  then raise exception 'researcher turn wrong'; end if;
end $$;
select 'ok: segments exclude withdrawn speakers, keep researcher turns';

-- Pending consent: excluded unless the study allows limited consent.
update source_speakers set participant_id = '5a000000-0000-0000-0000-000000000004' where speaker = 'B';
do $$ begin
  if exists (select 1 from ai_eligible_segments('50000000-0000-0000-0000-000000000001') where speaker = 'B') then raise exception 'pending leaked'; end if;
end $$;
update studies set ai_include_limited_consent = true where id = :S1;
do $$ begin
  if not exists (select 1 from ai_eligible_segments('50000000-0000-0000-0000-000000000001') where speaker = 'B') then raise exception 'switch ignored'; end if;
end $$;
select 'ok: pending consent follows the limited-consent switch';

-- Sensitive source: nothing unless the study allows it.
update research_sources set is_sensitive = true where id = :SRC;
do $$ begin
  if exists (select 1 from ai_eligible_segments('50000000-0000-0000-0000-000000000001')) then raise exception 'sensitive leaked'; end if;
end $$;
update research_sources set is_sensitive = false where id = :SRC;
select 'ok: sensitive source excluded';

-- Personal-data flags must match the source text.
insert into pii_flags (project_id, source_id, category, content, start_offset, end_offset, detector, origin, ai_rationale)
values (:P1, :SRC, 'email', 'jane@x.io', 20, 29, 'pattern', 'human', null);
do $$ begin
  begin
    insert into pii_flags (project_id, source_id, category, content, start_offset, end_offset, ai_rationale)
    values ('11111111-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001', 'name', 'Jane', 20, 29, 'x');
    raise exception 'non-verbatim flag accepted';
  exception when check_violation then null; end;
  begin
    insert into pii_flags (project_id, source_id, category, content, start_offset, end_offset, origin)
    values ('11111111-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001', 'name', 'daily', 30, 35, 'ai');
    raise exception 'AI flag without rationale accepted';
  exception when check_violation then null; end;
  begin
    update pii_flags set validation_status = 'accepted' where content = 'jane@x.io';
    raise exception 'review without reviewed_at accepted';
  exception when check_violation then null; end;
end $$;
update pii_flags set validation_status = 'accepted', reviewed_at = now(), reviewed_by = auth.uid() where content = 'jane@x.io';
select 'ok: personal-data flags verbatim and reviewed';

-- AI-suggested evidence: accepted only with a review.
insert into evidence (id, project_id, source_id, content, start_offset, end_offset, speaker, origin, validation_status, ai_rationale)
values ('e0000000-0000-0000-0000-000000000001', :P1, :SRC, 'I never book online.', 40, 60, 'B', 'ai', 'suggested', 'Avoids online booking');
do $$ begin
  begin
    update evidence set validation_status = 'accepted' where id = 'e0000000-0000-0000-0000-000000000001';
    raise exception 'unreviewed AI evidence accepted';
  exception when check_violation then null; end;
end $$;
update evidence set validation_status = 'accepted', reviewed_at = now(), reviewed_by = auth.uid() where id = 'e0000000-0000-0000-0000-000000000001';
select 'ok: AI evidence needs a review to be accepted';

-- Suggestion counts and AI tags.
insert into evidence (project_id, source_id, content, start_offset, end_offset, origin, validation_status, ai_rationale)
values (:P1, :SRC, 'I call jane@x.io daily.', 13, 36, 'ai', 'suggested', 'Calls daily');
insert into tags (project_id, name, origin) values (:P1, 'Phone booking', 'ai');
do $$ begin
  if (select evidence from source_ai_suggestion_counts('11111111-0000-0000-0000-000000000001')) <> 1 then raise exception 'evidence count wrong'; end if;
  if (select pii from source_ai_suggestion_counts('11111111-0000-0000-0000-000000000001')) <> 0 then raise exception 'pii count wrong'; end if;
  if (select origin from tags where name = 'Phone booking') <> 'ai' then raise exception 'tag origin'; end if;
end $$;
select 'ok: suggestion counts and AI tags';

-- Plans: members read theirs, nobody upgrades themselves.
reset role;
insert into workspace_plans (workspace_id, plan) select id, 'free' from workspaces where owner_id = 'aaaaaaaa-0000-0000-0000-000000000001';
set role authenticated;
do $$ begin
  if (select plan from workspace_plans) <> 'free' then raise exception 'member cannot read plan'; end if;
  begin
    update workspace_plans set plan = 'pro', status = 'active';
    raise exception 'member upgraded their own plan';
  exception when insufficient_privilege then null; end;
end $$;
select 'ok: plans are read-only for members';

-- Outsider sees nothing.
select set_config('request.jwt.claim.sub','bbbbbbbb-0000-0000-0000-000000000002',false);
do $$ begin
  if exists (select 1 from pii_flags) then raise exception 'outsider reads flags'; end if;
  if exists (select 1 from workspace_plans) then raise exception 'outsider reads plans'; end if;
  if exists (select 1 from ai_eligible_segments('50000000-0000-0000-0000-000000000001')) then raise exception 'outsider reads segments'; end if;
end $$;
select 'ok: outsider sees no flags or segments';
