-- Researcher notes test (migration 0034): replace_source_notes() anchoring,
-- ai_eligible_notes() consent filter + study switch, support-only (no evidence rows).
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
\set PA '''5a000000-0000-0000-0000-000000000001'''
insert into projects (id, workspace_id, name) select :P1, w.id, 'Booking' from workspaces w where owner_id = auth.uid();
insert into studies (id, project_id, title) values (:S1, :P1, 'Booking interviews');
insert into participants (id, project_id, label, consent_status, consent_recorded_at)
  values (:PA, :P1, 'P01', 'granted', now());

-- Transcript with three timed cues: 0:00, 10:00, 20:00 (ends 25:00).
insert into research_sources (id, project_id, study_id, participant_id, title, source_type, input_method, content_text, status)
values (:SRC, :P1, :S1, :PA, 'Interview', 'interview_transcript', 'paste',
        'Mod: Hello. P01: Hi there. Mod: Price? P01: Too high.', 'ready');
insert into source_segments (project_id, source_id, ordinal, kind, start_offset, end_offset, speaker, start_ms, end_ms) values
  (:P1, :SRC, 0, 'turn', 0, 10, 'Mod', 0, 599000),
  (:P1, :SRC, 1, 'turn', 11, 26, 'P01', 600000, 1199000),
  (:P1, :SRC, 2, 'turn', 27, 53, 'P01', 1200000, 1500000);

-- Timestamps on: anchors to the last segment at or before the time.
select replace_source_notes(:SRC, E'12:40 unsure\n21:00 sighed\n40:00 way past the end\nplain line', true,
  '[{"content":"unsure","ts_ms":760000},{"content":"sighed","ts_ms":1260000},{"content":"way past the end","ts_ms":2400000},{"content":"plain","ts_ms":null}]'::jsonb);
do $$ begin
  if (select count(*) from source_notes) <> 4 then raise exception 'wrong note count'; end if;
  if (select s.ordinal from source_notes n join source_segments s on s.id = n.anchor_segment_id where n.content = 'unsure') <> 1 then raise exception 'unsure anchored wrong'; end if;
  if (select s.ordinal from source_notes n join source_segments s on s.id = n.anchor_segment_id where n.content = 'sighed') <> 2 then raise exception 'sighed anchored wrong'; end if;
  if (select anchor_segment_id from source_notes where content = 'way past the end') is not null then raise exception 'past-the-end note anchored'; end if;
  if (select start_ms from source_notes where content = 'way past the end') <> 2400000 then raise exception 'time lost'; end if;
  if (select anchor_segment_id from source_notes where content = 'plain') is not null then raise exception 'untimed anchored'; end if;
end $$;
select 'ok: timestamped notes anchor to the transcript; out-of-range and untimed stay unanchored';

-- Timestamps off: times are ignored, notes are whole-interview.
select replace_source_notes(:SRC, 'a note', false, '[{"content":"a note","ts_ms":760000}]'::jsonb);
do $$ begin
  if (select count(*) from source_notes) <> 1 then raise exception 'not replaced'; end if;
  if (select start_ms from source_notes) is not null or (select anchor_segment_id from source_notes) is not null
    then raise exception 'time kept with toggle off'; end if;
  if (select notes_have_timestamps from research_sources where id = '50000000-0000-0000-0000-000000000001') then raise exception 'toggle stored wrong'; end if;
end $$;
select 'ok: toggle off keeps notes as whole-interview context';

-- Notes are never evidence.
do $$ begin
  if exists (select 1 from evidence) then raise exception 'notes created evidence'; end if;
end $$;
select 'ok: notes are not evidence rows';

-- AI filter: consent, switch, sensitive.
do $$ begin
  if (select count(*) from ai_eligible_notes('11111111-0000-0000-0000-000000000001')) <> 1 then raise exception 'granted note not eligible'; end if;
  if (select participant_label from ai_eligible_notes('11111111-0000-0000-0000-000000000001')) <> 'P01' then raise exception 'label wrong'; end if;
end $$;
update studies set ai_include_researcher_notes = false where id = :S1;
do $$ begin
  if exists (select 1 from ai_eligible_notes('11111111-0000-0000-0000-000000000001')) then raise exception 'study switch ignored'; end if;
end $$;
update studies set ai_include_researcher_notes = true where id = :S1;
update participants set consent_status = 'withdrawn' where id = :PA;
do $$ begin
  if exists (select 1 from ai_eligible_notes('11111111-0000-0000-0000-000000000001')) then raise exception 'withdrawn leaked'; end if;
end $$;
update participants set consent_status = 'limited' where id = :PA;
do $$ begin
  if exists (select 1 from ai_eligible_notes('11111111-0000-0000-0000-000000000001')) then raise exception 'limited leaked'; end if;
end $$;
update studies set ai_include_limited_consent = true where id = :S1;
do $$ begin
  if not exists (select 1 from ai_eligible_notes('11111111-0000-0000-0000-000000000001')) then raise exception 'limited switch ignored'; end if;
end $$;
update research_sources set is_sensitive = true where id = :SRC;
do $$ begin
  if exists (select 1 from ai_eligible_notes('11111111-0000-0000-0000-000000000001')) then raise exception 'sensitive leaked'; end if;
end $$;
select 'ok: notes follow consent, limited-consent, sensitive and the notes switch';

-- Clearing removes notes; an outsider cannot see or write them.
select replace_source_notes(:SRC, '', false, '[]'::jsonb);
do $$ begin
  if exists (select 1 from source_notes) then raise exception 'not cleared'; end if;
  if (select notes_text from research_sources where id = '50000000-0000-0000-0000-000000000001') is not null then raise exception 'text not cleared'; end if;
end $$;
select replace_source_notes(:SRC, 'private', false, '[{"content":"private","ts_ms":null}]'::jsonb);
reset role;
select set_config('request.jwt.claim.sub','bbbbbbbb-0000-0000-0000-000000000002',false);
set role authenticated;
do $$ begin
  if exists (select 1 from source_notes) then raise exception 'outsider reads notes'; end if;
  begin
    perform replace_source_notes('50000000-0000-0000-0000-000000000001', 'x', false, '[{"content":"x","ts_ms":null}]'::jsonb);
    raise exception 'outsider wrote notes';
  exception when no_data_found or insufficient_privilege then null;
  end;
end $$;
select 'ok: outsiders cannot read or write notes';

-- Deleting the source removes its notes.
reset role;
select set_config('request.jwt.claim.sub','aaaaaaaa-0000-0000-0000-000000000001',false);
set role authenticated;
delete from research_sources where id = :SRC;
do $$ begin
  if exists (select 1 from source_notes) then raise exception 'notes outlive source'; end if;
end $$;
select 'ok: notes go with their source';
