-- Phase 6d test: artifact_shares and shared_artifact() (migration 0022).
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
-- P01 granted, P02 limited, P03 withdrawn, P04 pending.
insert into participants (id, project_id, label, consent_status, consent_recorded_at) values
  ('5a000000-0000-0000-0000-000000000001', :P1, 'P01', 'granted', now()),
  ('5a000000-0000-0000-0000-000000000002', :P1, 'P02', 'limited', now()),
  ('5a000000-0000-0000-0000-000000000003', :P1, 'P03', 'withdrawn', now());
insert into participants (id, project_id, label) values ('5a000000-0000-0000-0000-000000000004', :P1, 'P04');
insert into research_sources (id, project_id, study_id, participant_id, title, source_type, input_method, content_text, status) values
  ('50000000-0000-0000-0000-000000000001', :P1, :S1, '5a000000-0000-0000-0000-000000000001', 'One', 'interview_transcript', 'paste', 'P01: Granted quote here.', 'ready'),
  ('50000000-0000-0000-0000-000000000002', :P1, :S1, '5a000000-0000-0000-0000-000000000002', 'Two', 'interview_transcript', 'paste', 'P02: Limited quote here.', 'ready'),
  ('50000000-0000-0000-0000-000000000003', :P1, :S1, '5a000000-0000-0000-0000-000000000003', 'Three', 'interview_transcript', 'paste', 'P03: Withdrawn quote here.', 'ready'),
  ('50000000-0000-0000-0000-000000000004', :P1, :S1, '5a000000-0000-0000-0000-000000000004', 'Four', 'interview_transcript', 'paste', 'P04: Pending quote here.', 'ready');
insert into evidence (id, project_id, source_id, content, start_offset, end_offset) values
  ('e0000000-0000-0000-0000-000000000001', :P1, '50000000-0000-0000-0000-000000000001', 'Granted quote here.', 5, 24),
  ('e0000000-0000-0000-0000-000000000002', :P1, '50000000-0000-0000-0000-000000000002', 'Limited quote here.', 5, 24),
  ('e0000000-0000-0000-0000-000000000003', :P1, '50000000-0000-0000-0000-000000000003', 'Withdrawn quote here.', 5, 26),
  ('e0000000-0000-0000-0000-000000000004', :P1, '50000000-0000-0000-0000-000000000004', 'Pending quote here.', 5, 24);
insert into insights (id, project_id, statement) values
  ('15000000-0000-0000-0000-000000000001', :P1, 'Standing insight'),
  ('15000000-0000-0000-0000-000000000002', :P1, 'Dismissed insight');
update insights set validation_status = 'rejected' where id = '15000000-0000-0000-0000-000000000002';
insert into artifacts (id, project_id, artifact_type, title) values (:A1, :P1, 'persona', 'The rebooker');
select save_artifact_version(:A1, '{"kind":"persona","name":"The rebooker","restoredFrom":1}'::jsonb, '[
  {"claim_path":"/sections/goals/0","insight_id":"15000000-0000-0000-0000-000000000001"},
  {"claim_path":"/sections/goals/1","insight_id":"15000000-0000-0000-0000-000000000002"},
  {"claim_path":"/sections/quotes/0","evidence_id":"e0000000-0000-0000-0000-000000000001"},
  {"claim_path":"/sections/quotes/1","evidence_id":"e0000000-0000-0000-0000-000000000002"},
  {"claim_path":"/sections/quotes/2","evidence_id":"e0000000-0000-0000-0000-000000000003"},
  {"claim_path":"/sections/quotes/3","evidence_id":"e0000000-0000-0000-0000-000000000004"}
]'::jsonb);

insert into artifact_shares (project_id, artifact_id, created_by) values (:P1, :A1, auth.uid())
returning token as tok \gset
do $$ begin
  if char_length((select token from artifact_shares)) <> 64 then raise exception 'token should be 64 hex characters'; end if;
end $$;
select 'ok: a member creates a link with a long random token';

-- Anyone with the link reads it without signing in.
reset role;
select set_config('request.jwt.claim.sub','',false);
set role anon;
select shared_artifact(:'tok') as shared \gset
reset role;
create temp table got as select :'shared'::jsonb as s;
do $$
declare s jsonb := (select s from got);
begin
  if s->>'title' <> 'The rebooker' or s->>'type' <> 'persona' then raise exception 'wrong artifact: %', s; end if;
  if s->'content' ? 'restoredFrom' then raise exception 'restoredFrom should be left out'; end if;
  if (select count(*) from jsonb_array_elements(s->'citations')) <> 2 then
    raise exception 'expected the standing insight and the granted quote only: %', s->'citations';
  end if;
  if not exists (select 1 from jsonb_array_elements(s->'citations') c
                 where c->>'kind' = 'evidence' and c->>'label' = 'Granted quote here.' and c->>'participant' = 'P01') then
    raise exception 'granted quote missing';
  end if;
  if s::text ~ '[0-9a-f]{8}-[0-9a-f]{4}-' then raise exception 'ids leaked: %', s; end if;
end $$;
select 'ok: anon reads it; only granted quotes and standing citations, no ids';

set role anon;
do $$ begin
  if exists (select 1 from artifact_shares) then raise exception 'anon must not see links'; end if;
exception when insufficient_privilege then null;
end $$;
do $$ begin
  if shared_artifact('nope') is not null or shared_artifact(repeat('0', 64)) is not null then
    raise exception 'unknown token should return null';
  end if;
end $$;
reset role;
select 'ok: anon cannot list links, and a wrong token returns nothing';

-- An outsider can't see or revoke the owner's links.
select set_config('request.jwt.claim.sub','bbbbbbbb-0000-0000-0000-000000000002',false);
set role authenticated;
do $$ begin
  if exists (select 1 from artifact_shares) then raise exception 'outsider sees links'; end if;
end $$;
update artifact_shares set revoked_at = now();
reset role;
do $$ begin
  if exists (select 1 from artifact_shares where revoked_at is not null) then raise exception 'outsider revoked a link'; end if;
end $$;
select 'ok: links are private to the project';

-- Revoked and expired links stop working; a revoked link stays revoked.
select set_config('request.jwt.claim.sub','aaaaaaaa-0000-0000-0000-000000000001',false);
set role authenticated;
update artifact_shares set revoked_at = now();
do $$ begin
  if shared_artifact((select token from artifact_shares)) is not null then raise exception 'revoked link still works'; end if;
  begin
    update artifact_shares set revoked_at = null;
    raise exception 'unrevoked a link';
  exception when check_violation then null;
  end;
end $$;
insert into artifact_shares (project_id, artifact_id, expires_at, created_at)
  values (:P1, :A1, now() - interval '1 minute', now() - interval '2 days');
do $$ begin
  if shared_artifact((select token from artifact_shares where expires_at is not null)) is not null then
    raise exception 'expired link still works';
  end if;
end $$;
select 'ok: revoked and expired links return nothing';

-- Archiving the artifact or deleting it ends its links.
insert into artifact_shares (project_id, artifact_id) values (:P1, :A1) returning token as tok2 \gset
update artifacts set status = 'archived' where id = :A1;
do $$ begin
  if shared_artifact((select token from artifact_shares where revoked_at is null and expires_at is null)) is not null then
    raise exception 'archived artifact still shared';
  end if;
end $$;
delete from artifacts where id = :A1;
do $$ begin
  if exists (select 1 from artifact_shares) then raise exception 'links outlive the artifact'; end if;
end $$;
reset role;
select 'ok: archiving or deleting the artifact ends its links';
