-- Project trash test (migration 0028): who can delete, the confirmation phrase,
-- what a project in the trash hides, restore, and the permanent purge cascade.
-- Every check prints ok; any failed check raises and stops the run.
\set ON_ERROR_STOP 1
insert into auth.users (id, email) values
  ('aaaaaaaa-0000-0000-0000-000000000001','a@example.com'),
  ('bbbbbbbb-0000-0000-0000-000000000002','b@example.com'),
  ('cccccccc-0000-0000-0000-000000000003','member@example.com');
-- c is a plain member of a's workspace.
insert into workspace_members (workspace_id, user_id, role)
select w.id, 'cccccccc-0000-0000-0000-000000000003', 'member'
from workspaces w where w.owner_id = 'aaaaaaaa-0000-0000-0000-000000000001';

select set_config('request.jwt.claim.sub','aaaaaaaa-0000-0000-0000-000000000001',false);
set role authenticated;
select id as ws from workspaces where owner_id = auth.uid() \gset
select set_config('my.ws', :'ws', false);
\set P1 '''11111111-0000-0000-0000-000000000001'''
\set P2 '''22222222-0000-0000-0000-000000000002'''
-- A full project (the Knowledge Model scenario), and a second one.
insert into projects (id, workspace_id, name) select :P1, w.id, 'Healthcare Patient Experience' from workspaces w where owner_id = auth.uid();
insert into projects (id, workspace_id, name) select :P2, w.id, 'Other' from workspaces w where owner_id = auth.uid();
insert into studies (id, project_id, title, goal, research_questions, methods, status) values ('51000000-0000-0000-0000-000000000001',:P1,'Appointment Experience','Understand booking','{"Where do patients get stuck?"}','{interview}','active');
insert into participants (id, project_id, label, consent_status, consent_recorded_at) values ('5a000000-0000-0000-0000-000000000004',:P1,'P04','granted',now());
insert into study_participants (study_id, participant_id, project_id) values ('51000000-0000-0000-0000-000000000001','5a000000-0000-0000-0000-000000000004',:P1);
insert into research_sources (id, project_id, study_id, participant_id, title, source_type, input_method, content_text) values ('50000000-0000-0000-0000-000000000004',:P1,'51000000-0000-0000-0000-000000000001','5a000000-0000-0000-0000-000000000004','Patient Interview #04','interview_transcript','paste','Interviewer: Tell me more. P04: I wasn''t sure whether my appointment was actually confirmed, so I called the hospital again.');
-- offsets 32..124 = the quote
insert into evidence (id, project_id, source_id, participant_id, content, start_offset, end_offset, speaker) values ('e0000000-0000-0000-0000-000000000001',:P1,'50000000-0000-0000-0000-000000000004','5a000000-0000-0000-0000-000000000004','I wasn''t sure whether my appointment was actually confirmed, so I called the hospital again.',32,124,'P04');
insert into evidence (id, project_id, source_id, evidence_type, content) values ('e0000000-0000-0000-0000-000000000002',:P1,'50000000-0000-0000-0000-000000000004','field_note','Patient checked phone repeatedly.');
insert into observations (id, project_id, study_id, kind, content) values ('0b000000-0000-0000-0000-000000000001',:P1,'51000000-0000-0000-0000-000000000001','pain_point','Patient unsure whether booking was confirmed');
insert into observations (id, project_id, kind, content, origin, validation_status, ai_rationale) values ('0b000000-0000-0000-0000-000000000002',:P1,'behaviour','Patient re-contacts the hospital to check','ai','suggested','Called the hospital again');
insert into evidence_links (project_id, evidence_id, observation_id) values (:P1,'e0000000-0000-0000-0000-000000000001','0b000000-0000-0000-0000-000000000001');
insert into themes (id, project_id, name) values ('7e000000-0000-0000-0000-000000000001',:P1,'Lack of confirmation and reassurance');
insert into theme_observations (theme_id, observation_id, project_id) values ('7e000000-0000-0000-0000-000000000001','0b000000-0000-0000-0000-000000000001',:P1),('7e000000-0000-0000-0000-000000000001','0b000000-0000-0000-0000-000000000002',:P1);
insert into insights (id, project_id, study_id, statement, confidence, confidence_basis) values ('15000000-0000-0000-0000-000000000001',:P1,'51000000-0000-0000-0000-000000000001','Patients experience uncertainty between booking and confirmation','high','7 of 12 interviews');
insert into insight_themes (insight_id, theme_id, project_id) values ('15000000-0000-0000-0000-000000000001','7e000000-0000-0000-0000-000000000001',:P1);
update insights set validation_status = 'accepted', reviewed_by = auth.uid(), reviewed_at = now() where id = '15000000-0000-0000-0000-000000000001';
insert into evidence_links (project_id, evidence_id, insight_id, stance, note) values (:P1,'e0000000-0000-0000-0000-000000000002','15000000-0000-0000-0000-000000000001','contradicts','Some patients just wait');
insert into insights (id, project_id, statement, validation_status, evidence_unavailable_reason) values ('15000000-0000-0000-0000-000000000003',:P1,'Stakeholder belief: cancellations are rare','accepted','From stakeholder interview, no participant evidence yet');
insert into opportunities (id, project_id, kind, title, priority) values ('0f000000-0000-0000-0000-000000000001',:P1,'how_might_we','How might we reassure patients right after booking?','now');
insert into opportunity_insights (opportunity_id, insight_id, project_id) values ('0f000000-0000-0000-0000-000000000001','15000000-0000-0000-0000-000000000001',:P1);
insert into decisions (id, project_id, title, status, decided_by, decided_at) values ('de000000-0000-0000-0000-000000000001',:P1,'Send instant booking confirmation by SMS','accepted',auth.uid(),now());
insert into decision_insights (decision_id, insight_id, project_id) values ('de000000-0000-0000-0000-000000000001','15000000-0000-0000-0000-000000000001',:P1);
insert into decision_opportunities (decision_id, opportunity_id, project_id) values ('de000000-0000-0000-0000-000000000001','0f000000-0000-0000-0000-000000000001',:P1);
insert into tags (id, project_id, name, category) values ('7a000000-0000-0000-0000-000000000001',:P1,'Booking','journey_stage');
insert into tag_assignments (project_id, tag_id, evidence_id) values (:P1,'7a000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000001');
insert into tag_assignments (project_id, tag_id, insight_id) values (:P1,'7a000000-0000-0000-0000-000000000001','15000000-0000-0000-0000-000000000001');
insert into artifacts (id, project_id, artifact_type, title) values ('a0000000-0000-0000-0000-000000000001',:P1,'persona','Anxious booker');
insert into artifact_versions (id, project_id, artifact_id, version, content, origin) values ('a1000000-0000-0000-0000-000000000001',:P1,'a0000000-0000-0000-0000-000000000001',1,'{"pain_points":["unsure if confirmed"]}','ai');
insert into artifact_citations (project_id, version_id, claim_path, insight_id, evidence_id) values (:P1,'a1000000-0000-0000-0000-000000000001','/pain_points/0','15000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000001');
update artifacts set current_version_id = 'a1000000-0000-0000-0000-000000000001' where id = 'a0000000-0000-0000-0000-000000000001';
insert into canvases (id, project_id, study_id, name, kind, external_tool, external_file_key) values ('ca000000-0000-0000-0000-000000000001',:P1,'51000000-0000-0000-0000-000000000001','Affinity map','affinity_map','figjam','FILEKEY');
insert into canvas_nodes (project_id, canvas_id, node_type, theme_id, x, y, external_node_id) values (:P1,'ca000000-0000-0000-0000-000000000001','theme','7e000000-0000-0000-0000-000000000001',0,0,'1:2');
insert into canvas_nodes (project_id, canvas_id, node_type, observation_id, x, y) values (:P1,'ca000000-0000-0000-0000-000000000001','observation','0b000000-0000-0000-0000-000000000001',20,40);
insert into canvas_nodes (project_id, canvas_id, node_type, note_text) values (:P1,'ca000000-0000-0000-0000-000000000001','note','Ask about cancellations next round');
insert into storage.objects (bucket_id, name) values ('research-sources','11111111-0000-0000-0000-000000000001/x/a.txt');

-- AI-made rows, so the purge meets the "set null" links that break a plain cascade.
insert into ai_runs (id, project_id, workspace_id, task, task_version, provider, model)
values ('a2000000-0000-0000-0000-000000000001', :P1, gen_random_uuid(), 'persona', 1, 'fake', 'fake-1');
insert into artifact_versions (id, project_id, artifact_id, version, content, origin, ai_run_id)
values ('a1000000-0000-0000-0000-000000000002', :P1, 'a0000000-0000-0000-0000-000000000001', 2, '{"pain_points":[]}', 'ai', 'a2000000-0000-0000-0000-000000000001');
update observations set ai_run_id = 'a2000000-0000-0000-0000-000000000001' where id = '0b000000-0000-0000-0000-000000000002';
insert into research_signals (project_id, topic, rationale, source_count, total_sources, participant_count, total_participants, theme_id, ai_run_id)
values (:P1, 'confirmation', 'Comes up a lot', 1, 1, 1, 1, '7e000000-0000-0000-0000-000000000001', 'a2000000-0000-0000-0000-000000000001');
insert into source_speakers (project_id, source_id, speaker, participant_id)
values (:P1, '50000000-0000-0000-0000-000000000004', 'P04', '5a000000-0000-0000-0000-000000000004');

-- 1. Phrase rule ----------------------------------------------------------------------
do $$ begin
  if not project_delete_phrase_matches('Delete Healthcare Patient Experience', 'Healthcare Patient Experience') then raise exception 'exact phrase refused'; end if;
  if not project_delete_phrase_matches('  delete   Healthcare Patient Experience ', 'Healthcare Patient Experience') then raise exception 'spaces / case refused'; end if;
  if not project_delete_phrase_matches(E'DELETE\tHealthcare Patient Experience', 'Healthcare Patient Experience') then raise exception 'tab refused'; end if;
  if project_delete_phrase_matches('Delete healthcare patient experience', 'Healthcare Patient Experience') then raise exception 'name case ignored'; end if;
  if project_delete_phrase_matches('DeleteHealthcare Patient Experience', 'Healthcare Patient Experience') then raise exception 'missing space accepted'; end if;
  if project_delete_phrase_matches('Healthcare Patient Experience', 'Healthcare Patient Experience') then raise exception 'missing word accepted'; end if;
  if project_delete_phrase_matches('Delete Healthcare Patient', 'Healthcare Patient Experience') then raise exception 'partial name accepted'; end if;
  if project_delete_phrase_matches(null, 'x') then raise exception 'null accepted'; end if;
end $$;
select 'ok: the phrase is "Delete <name>", delete in any case, name exact, spaces trimmed';

-- 2. Summary ----------------------------------------------------------------------------
do $$ declare s jsonb := project_delete_summary('11111111-0000-0000-0000-000000000001'); begin
  if (s->>'can_delete')::boolean is not true then raise exception 'owner should be able to delete: %', s; end if;
  if (s->>'studies')::int <> 1 or (s->>'sources')::int <> 1 or (s->>'quotes')::int <> 2
     or (s->>'observations')::int <> 2 or (s->>'themes')::int <> 1 or (s->>'insights')::int <> 2
     or (s->>'artifacts')::int <> 1 or (s->>'participants')::int <> 1 or (s->>'opportunities')::int <> 1 then
    raise exception 'wrong counts: %', s;
  end if;
  if (s->>'is_archived')::boolean then raise exception 'not archived yet'; end if;
end $$;
select 'ok: the summary counts what will be removed';

-- 3. Refusals -------------------------------------------------------------------------------
do $$ begin
  perform trash_project('11111111-0000-0000-0000-000000000001', 'Delete Healthcare Patient Experience');
  raise exception 'an active project was trashed';
exception when check_violation then null;
end $$;
select 'ok: only archived projects can be deleted';

update projects set status = 'archived' where id = :P1;

do $$ begin
  perform trash_project('11111111-0000-0000-0000-000000000001', 'Delete Healthcare');
  raise exception 'wrong phrase accepted';
exception when check_violation then null;
end $$;
select 'ok: the server checks the phrase';

do $$ begin
  update projects set deleted_at = now() where id = '11111111-0000-0000-0000-000000000001';
  raise exception 'direct trash should be refused';
exception when insufficient_privilege or check_violation then null;
end $$;
do $$ begin
  delete from projects where id = '11111111-0000-0000-0000-000000000001';
  if not exists (select 1 from projects where id = '11111111-0000-0000-0000-000000000001') then
    raise exception 'direct delete went through';
  end if;
end $$;
select 'ok: nobody trashes or deletes a project row directly';

reset role;
select set_config('request.jwt.claim.sub','cccccccc-0000-0000-0000-000000000003',false);
set role authenticated;
do $$ begin
  if (project_delete_summary('11111111-0000-0000-0000-000000000001')->>'can_delete')::boolean then
    raise exception 'member told they can delete';
  end if;
  perform trash_project('11111111-0000-0000-0000-000000000001', 'Delete Healthcare Patient Experience');
  raise exception 'member trashed a project';
exception when insufficient_privilege then null;
end $$;
select 'ok: plain members cannot delete';

reset role;
select set_config('request.jwt.claim.sub','bbbbbbbb-0000-0000-0000-000000000002',false);
set role authenticated;
do $$ begin
  perform trash_project('11111111-0000-0000-0000-000000000001', 'Delete Healthcare Patient Experience');
  raise exception 'outsider trashed a project';
exception when no_data_found then null;
end $$;
select 'ok: outsiders cannot delete (and learn nothing)';

-- 4. Trash -----------------------------------------------------------------------------------
reset role;
select set_config('request.jwt.claim.sub','aaaaaaaa-0000-0000-0000-000000000001',false);
set role authenticated;
select trash_project(:P1, '  delete Healthcare Patient Experience ') as purge_after \gset
do $$ begin
  if exists (select 1 from projects where id = '11111111-0000-0000-0000-000000000001') then raise exception 'trashed project still listed'; end if;
  if exists (select 1 from studies) or exists (select 1 from evidence) or exists (select 1 from insights)
     or exists (select 1 from artifacts) or exists (select 1 from canvases) then
    raise exception 'research of a trashed project still readable';
  end if;
  if exists (select 1 from storage.objects) then raise exception 'files of a trashed project still readable'; end if;
  if is_project_member('11111111-0000-0000-0000-000000000001') then raise exception 'still a member'; end if;
  if not exists (select 1 from projects where id = '22222222-0000-0000-0000-000000000002') then raise exception 'other project hidden'; end if;
end $$;
select 'ok: a project in the trash, its research and its files are closed';

do $$ begin
  insert into studies (project_id, title) values ('11111111-0000-0000-0000-000000000001', 'Sneaky');
  raise exception 'wrote into a trashed project';
exception when insufficient_privilege then null;
end $$;
select 'ok: nobody writes into a trashed project';

do $$ declare r record; begin
  select * into r from trashed_projects((select workspace_id from projects where id = '22222222-0000-0000-0000-000000000002'));
  if r.id <> '11111111-0000-0000-0000-000000000001' or not r.can_restore or r.deleted_by_email <> 'a@example.com' then
    raise exception 'trash list wrong: %', r;
  end if;
  if r.purge_after < now() + interval '29 days' or r.purge_after > now() + interval '31 days' then
    raise exception 'purge date wrong: %', r.purge_after;
  end if;
end $$;
select 'ok: the trash lists it with who deleted it and when it goes for good';

-- Member sees the trash, cannot restore.
reset role;
select set_config('request.jwt.claim.sub','cccccccc-0000-0000-0000-000000000003',false);
set role authenticated;
do $$ begin
  if (select count(*) from trashed_projects(current_setting('my.ws')::uuid)) <> 1 then
    raise exception 'member should see the trash';
  end if;
  if (select bool_or(can_restore) from trashed_projects(current_setting('my.ws')::uuid)) then
    raise exception 'member told they can restore';
  end if;
  perform restore_project('11111111-0000-0000-0000-000000000001');
  raise exception 'member restored';
exception when insufficient_privilege then null;
end $$;
select 'ok: members see the trash but cannot restore';

-- Outsider sees nothing.
reset role;
select set_config('request.jwt.claim.sub','bbbbbbbb-0000-0000-0000-000000000002',false);
set role authenticated;
do $$ begin
  if exists (select 1 from trashed_projects(current_setting('my.ws')::uuid)) then raise exception 'outsider sees trash'; end if;
  if (select count(*) from trashed_projects(null)) <> 0 then raise exception 'outsider sees trash'; end if;
end $$;
select 'ok: outsiders do not see the trash';

-- 5. Restore ---------------------------------------------------------------------------------
reset role;
select set_config('request.jwt.claim.sub','aaaaaaaa-0000-0000-0000-000000000001',false);
set role authenticated;
select restore_project(:P1);
do $$ begin
  if (select status from projects where id = '11111111-0000-0000-0000-000000000001') <> 'archived' then raise exception 'restore should keep it archived'; end if;
  if (select count(*) from evidence) <> 2 or (select count(*) from storage.objects) <> 1 then raise exception 'research not back after restore'; end if;
end $$;
select 'ok: restore brings the project back, archived, with all its research';

-- 6. Expiry and purge (the daily job, as service role) ----------------------------------------
select trash_project(:P1, 'Delete Healthcare Patient Experience');
reset role;
do $$ begin
  if (select count(*) from expired_trashed_projects(50)) <> 0 then raise exception 'not expired yet'; end if;
end $$;
update projects set deleted_at = now() - interval '30 days 1 minute' where id = :P1;
do $$ begin
  if (select array_agg(id) from expired_trashed_projects(50)) <> array['11111111-0000-0000-0000-000000000001'::uuid] then
    raise exception 'expired project not found';
  end if;
end $$;
do $$ begin
  if purge_trashed_project('22222222-0000-0000-0000-000000000002') then raise exception 'purged a live project'; end if;
end $$;
select purge_trashed_project(:P1) as purged \gset
\if :purged
\else
  select 1/0 as purge_refused;
\endif
do $$ begin
  if exists (select 1 from studies where project_id = '11111111-0000-0000-0000-000000000001')
     or exists (select 1 from evidence where project_id = '11111111-0000-0000-0000-000000000001')
     or exists (select 1 from artifact_versions where project_id = '11111111-0000-0000-0000-000000000001')
     or exists (select 1 from canvas_nodes where project_id = '11111111-0000-0000-0000-000000000001')
     or exists (select 1 from change_feed where project_id = '11111111-0000-0000-0000-000000000001') then
    raise exception 'purge left rows behind';
  end if;
end $$;
select 'ok: after 30 days the project and everything in it can be removed for good';
