-- Phase 7a test: API tokens, plugin sign-in, rate limits, change feed,
-- consent-safe quotes and plugin writes (migration 0023).
-- Every check prints ok; any failed check raises and stops the run.
\set ON_ERROR_STOP 1
grant usage on schema public to anon;
insert into auth.users (id, email) values
  ('aaaaaaaa-0000-0000-0000-000000000001','owner@example.com'),
  ('bbbbbbbb-0000-0000-0000-000000000002','outsider@example.com');
select set_config('request.jwt.claim.sub','aaaaaaaa-0000-0000-0000-000000000001',false);
set role authenticated;
\set P1 '''11111111-0000-0000-0000-000000000001'''
\set S1 '''51000000-0000-0000-0000-000000000001'''
insert into projects (id, workspace_id, name) select :P1, w.id, 'Booking' from workspaces w where owner_id = auth.uid();
insert into studies (id, project_id, title) values (:S1, :P1, 'Booking interviews');

-- 1. Personal access tokens ------------------------------------------------------
select token as tok, id as tok_id from api_create_token('My script', array['read','write'], 30) \gset
select set_config('my.tok', :'tok', false);
do $$ begin
  if (select count(*) from api_tokens) <> 1 then raise exception 'owner should see their token'; end if;
  if exists (select 1 from api_tokens where token_hash like 'rsg_%') then raise exception 'only the hash is stored'; end if;
  if (select scopes from api_tokens) <> array['read','write'] then raise exception 'scopes not kept'; end if;
  if (select expires_at from api_tokens) < now() + interval '29 days' then raise exception 'expiry not set'; end if;
end $$;
select 'ok: a person creates a token; only its hash and prefix are stored';

do $$ begin
  insert into api_tokens (user_id, name, token_prefix, token_hash)
  values (auth.uid(), 'sneaky', 'rsg_000000', repeat('0', 64));
  raise exception 'direct insert should be refused';
exception when insufficient_privilege then null;
end $$;
select 'ok: tokens can only be made through api_create_token';

do $$ begin
  perform api_create_token('Bad', array['write'], null);
  raise exception 'write without read should be refused';
exception when check_violation then null;
end $$;
select 'ok: every token can read';

reset role;
select set_config('request.jwt.claim.sub','bbbbbbbb-0000-0000-0000-000000000002',false);
set role authenticated;
do $$ begin
  if (select count(*) from api_tokens) <> 0 then raise exception 'outsider sees a token'; end if;
  if api_revoke_token((select id from api_tokens limit 1)) then raise exception 'outsider revoked'; end if;
end $$;
select 'ok: nobody else sees or revokes a token';

-- 2. Authentication and rate limits ----------------------------------------------
reset role;
select set_config('request.jwt.claim.sub','',false);
set role anon;
select user_id as who, scopes as sc, rate_limited as rl from api_authenticate(:'tok') \gset
do $$ begin
  if (select count(*) from api_authenticate('rsg_' || repeat('a', 64))) <> 0 then raise exception 'unknown token accepted'; end if;
  if (select count(*) from api_authenticate('not a token')) <> 0 then raise exception 'malformed token accepted'; end if;
end $$;
\if :{?who}
\else
  \echo 'FAIL: token not accepted'
  select 1/0;
\endif
select case when :'who' = 'aaaaaaaa-0000-0000-0000-000000000001' and :'rl' = 'f'
  then 'ok: a token signs in as its owner' else 1/0 || '' end;

do $$
declare
  r record;
begin
  for i in 1..600 loop
    select * into r from api_authenticate(current_setting('my.tok'));
  end loop;
  if not r.rate_limited then raise exception 'should be rate limited past 600 a minute'; end if;
end $$;
select 'ok: rate limited past 600 requests a minute';

-- 3. Revoking ----------------------------------------------------------------------
reset role;
select set_config('request.jwt.claim.sub','aaaaaaaa-0000-0000-0000-000000000001',false);
set role authenticated;
select api_revoke_token(:'tok_id') as revoked \gset
reset role;
set role anon;
do $$ begin
  if (select count(*) from api_authenticate(current_setting('my.tok'))) <> 0 then
    raise exception 'revoked token still works';
  end if;
end $$;
select 'ok: a revoked token stops working';

-- 4. Plugin sign-in (device code) ------------------------------------------------
select device_code as dev, user_code as uc from api_device_start('FigJam plugin') \gset
select set_config('my.uc', :'uc', false);
select case when :'uc' ~ '^[A-Z]{4}-[A-Z]{4}$' then 'ok: device code started' else 1/0 || '' end;
select status as st from api_device_exchange(:'dev') \gset
select case when :'st' = 'authorization_pending' then 'ok: pending until approved' else 1/0 || '' end;
select status as st from api_device_exchange(:'dev') \gset
select case when :'st' = 'slow_down' then 'ok: polling too fast is slowed down' else 1/0 || '' end;

do $$ begin
  perform api_device_decide(current_setting('my.uc'), true);
  raise exception 'anon should not approve';
exception when insufficient_privilege then null;
end $$;
select 'ok: only a signed-in person can approve';

reset role;
select set_config('request.jwt.claim.sub','aaaaaaaa-0000-0000-0000-000000000001',false);
set role authenticated;
select status as lst, client_name as cn from api_device_lookup(lower(:'uc')) \gset
select case when :'lst' = 'pending' and :'cn' = 'FigJam plugin' then 'ok: approval page sees the request' else 1/0 || '' end;
select api_device_decide(:'uc', true) as ok1 \gset
select api_device_decide(:'uc', false) as ok2 \gset
select case when :'ok1' = 't' and :'ok2' = 'f' then 'ok: approved once, can''t be flipped' else 1/0 || '' end;

reset role;
update api_device_codes set last_polled_at = null;
set role anon;
select status as st, token as ptok, scopes as psc from api_device_exchange(:'dev') \gset
select case when :'st' = 'ok' and :'ptok' ~ '^rsg_[0-9a-f]{64}$' then 'ok: the plugin gets a token once approved' else 1/0 || '' end;
select status as st from api_device_exchange(:'dev') \gset
select case when :'st' = 'expired_token' then 'ok: a device code works once' else 1/0 || '' end;
select user_id as who from api_authenticate(:'ptok') \gset
select case when :'who' = 'aaaaaaaa-0000-0000-0000-000000000001' then 'ok: the plugin token signs in as the approver' else 1/0 || '' end;
reset role;
select set_config('my.ptok', :'ptok', false);
do $$ begin
  if (select kind from api_tokens where token_hash = api_token_hash(current_setting('my.ptok'))) <> 'plugin' then
    raise exception 'plugin tokens should be labelled';
  end if;
end $$;
select 'ok: plugin tokens are labelled';

set role anon;
select device_code as dev2, user_code as uc2 from api_device_start('FigJam plugin') \gset
reset role;
select set_config('request.jwt.claim.sub','aaaaaaaa-0000-0000-0000-000000000001',false);
set role authenticated;
select api_device_decide(:'uc2', false);
reset role;
set role anon;
select status as st from api_device_exchange(:'dev2') \gset
select case when :'st' = 'access_denied' then 'ok: a denied sign-in gets no token' else 1/0 || '' end;
reset role;
update api_device_codes set expires_at = now() - interval '1 second', created_at = now() - interval '20 minutes'
where user_code = :'uc2';
set role anon;
select device_code as dev3, user_code as uc3 from api_device_start('FigJam plugin') \gset
reset role;
update api_device_codes set expires_at = now() - interval '1 second', created_at = now() - interval '20 minutes'
where user_code = :'uc3';
set role anon;
select status as st from api_device_exchange(:'dev3') \gset
select case when :'st' = 'expired_token' then 'ok: an unapproved code expires' else 1/0 || '' end;

-- 5. Change feed, consent-safe quotes and plugin writes --------------------------
reset role;
select set_config('request.jwt.claim.sub','aaaaaaaa-0000-0000-0000-000000000001',false);
set role authenticated;
insert into participants (id, project_id, label, consent_status, consent_recorded_at) values
  ('5a000000-0000-0000-0000-000000000001', :P1, 'P01', 'granted', now()),
  ('5a000000-0000-0000-0000-000000000003', :P1, 'P03', 'withdrawn', now());
insert into research_sources (id, project_id, study_id, participant_id, title, source_type, input_method, content_text, status, is_sensitive) values
  ('50000000-0000-0000-0000-000000000001', :P1, :S1, '5a000000-0000-0000-0000-000000000001', 'One', 'interview_transcript', 'paste', 'P01: Granted quote here.', 'ready', false),
  ('50000000-0000-0000-0000-000000000003', :P1, :S1, '5a000000-0000-0000-0000-000000000003', 'Three', 'interview_transcript', 'paste', 'P03: Withdrawn quote here.', 'ready', false),
  ('50000000-0000-0000-0000-000000000005', :P1, :S1, null, 'Five', 'notes', 'paste', 'Sensitive quote here.', 'ready', true);
insert into evidence (id, project_id, source_id, content, start_offset, end_offset) values
  ('e0000000-0000-0000-0000-000000000001', :P1, '50000000-0000-0000-0000-000000000001', 'Granted quote here.', 5, 24),
  ('e0000000-0000-0000-0000-000000000002', :P1, '50000000-0000-0000-0000-000000000001', 'P01', 0, 3),
  ('e0000000-0000-0000-0000-000000000003', :P1, '50000000-0000-0000-0000-000000000003', 'Withdrawn quote here.', 5, 26),
  ('e0000000-0000-0000-0000-000000000005', :P1, '50000000-0000-0000-0000-000000000005', 'Sensitive quote here.', 0, 21);
update evidence set validation_status = 'rejected' where id = 'e0000000-0000-0000-0000-000000000002';
do $$ begin
  if (select array_agg(id::text order by id) from api_quotes('11111111-0000-0000-0000-000000000001'))
     <> array['e0000000-0000-0000-0000-000000000001'] then
    raise exception 'api_quotes should return only the granted, not-dismissed, not-sensitive quote';
  end if;
  if (select participant from api_quotes('11111111-0000-0000-0000-000000000001')) <> 'P01' then
    raise exception 'participant should appear by code';
  end if;
end $$;
select 'ok: quotes leave out withdrawn consent, sensitive sources and dismissed quotes';

insert into themes (id, project_id, name) values
  ('7e000000-0000-0000-0000-000000000001', :P1, 'Rebooking'),
  ('7e000000-0000-0000-0000-000000000002', :P1, 'Trust');
insert into observations (id, project_id, content) values
  ('0b000000-0000-0000-0000-000000000001', :P1, 'People rebook on the phone');
insert into theme_observations (theme_id, observation_id, project_id) values
  ('7e000000-0000-0000-0000-000000000001', '0b000000-0000-0000-0000-000000000001', :P1);

select max(seq) as before_move from change_feed \gset
select set_config('my.before', :'before_move', false);
select api_move_observation(:P1, '0b000000-0000-0000-0000-000000000001', '7e000000-0000-0000-0000-000000000002', '7e000000-0000-0000-0000-000000000001') as moved \gset
do $$ begin
  if (select array_agg(theme_id::text) from theme_observations) <> array['7e000000-0000-0000-0000-000000000002'] then
    raise exception 'move should leave the old theme';
  end if;
end $$;
select case when :'moved' = 't' then 'ok: moving an observation changes its theme' else 1/0 || '' end;
do $$ begin
  if (select string_agg(entity || ':' || op, ',' order by seq) from change_feed where seq > current_setting('my.before')::bigint)
     <> 'theme_observation:delete,theme_observation:insert' then
    raise exception 'feed should record the move: %', (select string_agg(entity || ':' || op, ',' order by seq) from change_feed where seq > current_setting('my.before')::bigint);
  end if;
end $$;
select 'ok: the change feed records the move in order';

select api_move_observation(:P1, '0b000000-0000-0000-0000-000000000001', '7e000000-0000-0000-0000-000000000001', '7e000000-0000-0000-0000-000000000002', true);
do $$ begin
  if (select count(*) from theme_observations) <> 2 then raise exception 'Alt-drag should keep both themes'; end if;
end $$;
select 'ok: adding keeps the observation in both themes';
select api_move_observation(:P1, '0b000000-0000-0000-0000-000000000001', '7e000000-0000-0000-0000-000000000001', null, true) as again \gset
select case when :'again' = 'f' then 'ok: a move that changes nothing says so' else 1/0 || '' end;

select api_create_draft_observation(:P1, '  New sticky from FigJam ', null, '7e000000-0000-0000-0000-000000000001') as draft \gset
select set_config('my.draft', :'draft', false);
do $$ begin
  if (select validation_status || '/' || origin || '/' || content from observations where id = current_setting('my.draft')::uuid)
     <> 'draft/import/New sticky from FigJam' then
    raise exception 'new stickies should be draft observations';
  end if;
  if (select validation_status from theme_observations where observation_id = current_setting('my.draft')::uuid) <> 'draft' then
    raise exception 'its grouping should be a draft too';
  end if;
end $$;
select 'ok: a new sticky becomes a draft observation to review';

update themes set updated_at = now() + interval '1 second' where id = '7e000000-0000-0000-0000-000000000001';
select max(seq) as after_touch from change_feed \gset
select set_config('my.touch', :'after_touch', false);
update themes set name = 'Rebooking by phone' where id = '7e000000-0000-0000-0000-000000000001';
do $$ begin
  if (select entity || ':' || op from change_feed where seq > current_setting('my.touch')::bigint) <> 'theme:update' then
    raise exception 'a rename should be recorded once';
  end if;
end $$;
select 'ok: a rename is recorded; a no-op update is not';

reset role;
select set_config('request.jwt.claim.sub','bbbbbbbb-0000-0000-0000-000000000002',false);
set role authenticated;
do $$ begin
  if (select count(*) from change_feed) <> 0 then raise exception 'outsider reads the feed'; end if;
  if (select count(*) from api_quotes('11111111-0000-0000-0000-000000000001')) <> 0 then raise exception 'outsider reads quotes'; end if;
  begin
    perform api_move_observation('11111111-0000-0000-0000-000000000001', '0b000000-0000-0000-0000-000000000001', '7e000000-0000-0000-0000-000000000002');
    raise exception 'outsider moved an observation';
  exception when no_data_found then null;
  end;
end $$;
select 'ok: outsiders can''t read the feed or quotes, or move anything';

-- Since 0028 people move projects to the trash; the row is removed later by
-- the daily job (service role), which is what this delete stands for.
reset role;
delete from projects where id = :P1;
do $$ begin
  if (select count(*) from change_feed) <> 0 then raise exception 'feed should go with the project'; end if;
end $$;
select 'ok: deleting a project clears its feed';
