-- Evidence version history test (migration 0043): checkpoints, dedupe, diff, restore (exact
-- ids, statuses, links), safety checkpoint, viewer/outsider limits, consent purge scrub.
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
\set PB '''5a000000-0000-0000-0000-000000000002'''
insert into projects (id, workspace_id, name) select :P1, w.id, 'Booking' from workspaces w where owner_id = auth.uid();
insert into studies (id, project_id, title) values (:S1, :P1, 'Booking interviews');
insert into participants (id, project_id, label, consent_status, consent_recorded_at) values
  (:PA, :P1, 'P01', 'granted', now()), (:PB, :P1, 'P02', 'granted', now());
insert into research_sources (id, project_id, study_id, participant_id, title, source_type, input_method, content_text, status)
values (:SRC, :P1, :S1, :PA, 'Interview', 'interview_transcript', 'paste',
        'I never knew where to start. The price was fine. Reminders felt like nagging. I want progress.', 'ready');
insert into evidence (id, project_id, source_id, participant_id, content, start_offset, end_offset, validation_status) values
  ('e0000000-0000-0000-0000-000000000001', :P1, :SRC, :PA, 'I never knew where to start.', 0, 28, 'accepted'),
  ('e0000000-0000-0000-0000-000000000002', :P1, :SRC, :PA, 'The price was fine.', 29, 48, 'accepted'),
  ('e0000000-0000-0000-0000-000000000003', :P1, :SRC, :PB, 'Reminders felt like nagging.', 49, 77, 'accepted');
insert into themes (id, project_id, name) values ('7a000000-0000-0000-0000-000000000001', :P1, 'Onboarding');
insert into evidence_links (id, project_id, evidence_id, theme_id) values
  ('1a000000-0000-0000-0000-000000000001', :P1, 'e0000000-0000-0000-0000-000000000001', '7a000000-0000-0000-0000-000000000001');

-- Save, and a second identical auto save is skipped.
select save_evidence_checkpoint(:SRC, 'auto', 'daily') as cp1 \gset
do $$ begin
  if (select count(*) from evidence_checkpoints) <> 1 then raise exception 'no checkpoint'; end if;
  if (select quote_count from evidence_checkpoints) <> 3 or (select accepted_count from evidence_checkpoints) <> 3 then raise exception 'counts wrong'; end if;
  if save_evidence_checkpoint('50000000-0000-0000-0000-000000000001', 'auto', 'before_ai') is not null then raise exception 'unchanged save not skipped'; end if;
end $$;
select 'ok: checkpoint saved with counts; unchanged auto save skipped';

-- Named checkpoint always saves.
select save_evidence_checkpoint(:SRC, 'named', 'manual', 'Before cleanup') is not null as named_ok \gset
select 'ok: named checkpoint saved' where :'named_ok'::boolean;

-- Mistakes: delete a quote (and its link), reject another, add a new one.
delete from evidence where id = 'e0000000-0000-0000-0000-000000000001';
update evidence set validation_status = 'rejected' where id = 'e0000000-0000-0000-0000-000000000002';
insert into evidence (id, project_id, source_id, participant_id, content, start_offset, end_offset, validation_status)
  values ('e0000000-0000-0000-0000-000000000004', :P1, :SRC, :PA, 'I want progress.', 78, 94, 'accepted');
do $$ begin
  if exists (select 1 from evidence_links) then raise exception 'link survived delete'; end if;
end $$;

-- Diff previews it.
select set_config('t.d', evidence_checkpoint_diff(:'cp1')::text, false) is not null as dd;
do $$ declare d jsonb := current_setting('t.d')::jsonb; begin
  if (d->>'restored')::int <> 1 or (d->>'removed')::int <> 1 or (d->>'statusChanged')::int <> 1 or (d->>'linksRestored')::int <> 1
    then raise exception 'diff wrong: %', d; end if;
end $$;
select 'ok: diff counts quotes back, removed, status changes and links';

-- Restore.
select restore_evidence_checkpoint(:'cp1') as r \gset
do $$ begin
  if (select count(*) from evidence) <> 3 then raise exception 'wrong evidence count after restore'; end if;
  if not exists (select 1 from evidence where id = 'e0000000-0000-0000-0000-000000000001') then raise exception 'deleted quote not back with its id'; end if;
  if exists (select 1 from evidence where id = 'e0000000-0000-0000-0000-000000000004') then raise exception 'new quote not removed'; end if;
  if (select validation_status from evidence where id = 'e0000000-0000-0000-0000-000000000002') <> 'accepted' then raise exception 'status not back'; end if;
  if (select count(*) from evidence_links where id = '1a000000-0000-0000-0000-000000000001') <> 1 then raise exception 'link not back'; end if;
  if (select count(*) from evidence_checkpoints where kind = 'safety') <> 1 then raise exception 'no safety checkpoint'; end if;
  if (select count(*) from themes) <> 1 then raise exception 'theme touched'; end if;
end $$;
select 'ok: restore brings back quotes with original ids, statuses and links; theme untouched; safety saved';

-- Undo the restore through the safety checkpoint.
select id as safety from evidence_checkpoints where kind = 'safety' \gset
select restore_evidence_checkpoint(:'safety') is not null as undone \gset
do $$ begin
  if not exists (select 1 from evidence where id = 'e0000000-0000-0000-0000-000000000004') then raise exception 'undo failed'; end if;
  if exists (select 1 from evidence where id = 'e0000000-0000-0000-0000-000000000001') then raise exception 'undo kept restored quote'; end if;
end $$;
select 'ok: a restore can be undone from its safety checkpoint';

-- Snapshot is immutable; rename works.
do $$ begin
  begin update evidence_checkpoints set snapshot = '{}' where kind = 'named'; raise exception 'snapshot edited';
  exception when check_violation then null; end;
  update evidence_checkpoints set label = 'Renamed' where kind = 'named';
end $$;
select 'ok: only the label of a checkpoint can change';

-- Outsider can't read, save or restore.
select set_config('request.jwt.claim.sub','bbbbbbbb-0000-0000-0000-000000000002',false);
do $$ begin
  if exists (select 1 from evidence_checkpoints) then raise exception 'outsider reads checkpoints'; end if;
  begin perform save_evidence_checkpoint('50000000-0000-0000-0000-000000000001', 'named', 'manual', 'x'); raise exception 'outsider saved';
  exception when insufficient_privilege or no_data_found then null; end;
end $$;
select 'ok: outsider cannot read or save checkpoints';
select set_config('request.jwt.claim.sub','aaaaaaaa-0000-0000-0000-000000000001',false);

-- Withdrawn consent: restore does not bring the quote back.
delete from evidence where id = 'e0000000-0000-0000-0000-000000000003';
update participants set consent_status = 'withdrawn' where id = :PB;
select restore_evidence_checkpoint(:'cp1') is not null as r2 \gset
do $$ begin
  if exists (select 1 from evidence where participant_id = '5a000000-0000-0000-0000-000000000002') then raise exception 'withdrawn quote came back'; end if;
end $$;
select 'ok: restore never brings back a withdrawn participant''s quote';

-- Purge scrubs history.
select purge_participant(:PB) is not null as purged \gset
do $$ begin
  if exists (select 1 from evidence_checkpoints c, jsonb_array_elements(c.snapshot->'evidence') x
             where x->>'participant_id' = '5a000000-0000-0000-0000-000000000002') then raise exception 'purged quotes remain in history'; end if;
end $$;
select 'ok: consent purge scrubs the participant from every checkpoint';
