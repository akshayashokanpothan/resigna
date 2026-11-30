-- Knowledge search test: search_knowledge() (migration 0019).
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
  ('5a000000-0000-0000-0000-000000000003', :P1, 'P03', 'withdrawn', now());

insert into research_sources (id, project_id, study_id, participant_id, title, source_type, input_method, content_text, status) values
  ('50000000-0000-0000-0000-000000000001', :P1, :S1, '5a000000-0000-0000-0000-000000000001', 'Interview 1', 'interview_transcript', 'paste',
   'P01: I was not sure the booking was confirmed, so I called again.', 'ready'),
  ('50000000-0000-0000-0000-000000000003', :P1, :S1, '5a000000-0000-0000-0000-000000000003', 'Interview 3', 'interview_transcript', 'paste',
   'P03: The booking confirmation never arrived.', 'ready');

insert into evidence (id, project_id, source_id, content, start_offset, end_offset) values
  ('e0000000-0000-0000-0000-000000000001', :P1, '50000000-0000-0000-0000-000000000001', 'I was not sure the booking was confirmed, so I called again.', 5, 65),
  ('e0000000-0000-0000-0000-000000000003', :P1, '50000000-0000-0000-0000-000000000003', 'The booking confirmation never arrived.', 5, 44);

insert into themes (id, project_id, name, description) values
  ('7e000000-0000-0000-0000-000000000001', :P1, 'Booking confirmation', 'Patients unsure whether a booking went through');
insert into themes (id, project_id, name, origin, validation_status, ai_rationale) values
  ('7e000000-0000-0000-0000-000000000002', :P1, 'Booking anxiety', 'ai', 'suggested', 'Several quotes');
insert into insights (id, project_id, statement, validation_status) values
  ('15000000-0000-0000-0000-000000000001', :P1, 'Patients call again when booking is not confirmed', 'draft'),
  ('15000000-0000-0000-0000-000000000002', :P1, 'Booking reminders are ignored', 'rejected');

-- Themes: accepted only.
do $$ begin
  if (select array_agg(title) from search_knowledge((select workspace_id from projects limit 1), 'booking') where kind = 'theme')
     is distinct from array['Booking confirmation'] then raise exception 'theme results wrong'; end if;
end $$;
select 'ok: themes accepted only';

-- Insights: draft and accepted, not rejected.
do $$ begin
  if (select array_agg(id::text) from search_knowledge((select workspace_id from projects limit 1), 'BOOKING') where kind = 'insight')
     is distinct from array['15000000-0000-0000-0000-000000000001'] then raise exception 'insight results wrong'; end if;
end $$;
select 'ok: insights skip rejected, match is case-insensitive';

-- Quotes: withdrawn participant (via the source) left out; detail is the participant label.
do $$ begin
  if (select array_agg(detail || '|' || snippet) from search_knowledge((select workspace_id from projects limit 1), 'booking') where kind = 'quote')
     is distinct from array['P01|Interview 1'] then raise exception 'quote results wrong'; end if;
end $$;
select 'ok: quotes skip withdrawn consent';

-- Long quotes are cut around the match.
insert into evidence (id, project_id, source_id, content, evidence_type) values
  ('e0000000-0000-0000-0000-000000000009', :P1, '50000000-0000-0000-0000-000000000001', repeat('x ', 300) || 'needle' || repeat(' y', 300), 'field_note');
do $$ declare t text; begin
  select title into t from search_knowledge((select workspace_id from projects limit 1), 'needle') where kind = 'quote';
  if t is null or char_length(t) > 240 or t not like '…%needle%…' then raise exception 'long quote not cut: %', t; end if;
end $$;
select 'ok: long quotes cut around the match';

-- Wildcards are literal; one-letter terms return nothing.
do $$ begin
  if exists (select 1 from search_knowledge((select workspace_id from projects limit 1), '%')) then raise exception 'wildcard matched'; end if;
  if exists (select 1 from search_knowledge((select workspace_id from projects limit 1), '_o')) then raise exception 'underscore matched'; end if;
end $$;
select 'ok: wildcards are literal';

-- Another user sees nothing, even with the owner's workspace id.
select workspace_id as ws from projects limit 1 \gset
select set_config('request.jwt.claim.sub','bbbbbbbb-0000-0000-0000-000000000002',false);
select count(*) as leaked from search_knowledge(:'ws', 'booking') \gset
\if :leaked
  do $$ begin raise exception 'outsider sees results'; end $$;
\endif
select 'ok: RLS hides other workspaces';
