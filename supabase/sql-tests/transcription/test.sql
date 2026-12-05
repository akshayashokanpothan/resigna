-- Transcription allowance test (migration 0014): free plan limit in whole
-- minutes, paid plan unlimited, members only, rows only via the function.
-- Every check prints ok; any failed check raises and stops the run.
\set ON_ERROR_STOP 1
insert into auth.users (id, email) values
  ('aaaaaaaa-0000-0000-0000-000000000001','owner@example.com'),
  ('bbbbbbbb-0000-0000-0000-000000000002','outsider@example.com');
select set_config('request.jwt.claim.sub','aaaaaaaa-0000-0000-0000-000000000001',false);
set role authenticated;
\set P1 '''11111111-0000-0000-0000-000000000001'''
insert into projects (id, workspace_id, name) select :P1, w.id, 'Invoicing' from workspaces w where owner_id = auth.uid();

do $$ declare a record; begin
  select * into a from transcription_allowance('11111111-0000-0000-0000-000000000001');
  if a.plan <> 'free' or a.used_minutes <> 0 or a.limit_minutes <> 120 then
    raise exception 'fresh allowance wrong: %', a; end if;
  -- 17 min 12 s counts as 18 minutes.
  select * into a from record_transcription('11111111-0000-0000-0000-000000000001', 1032);
  if a.used_minutes <> 18 then raise exception 'rounding wrong: %', a; end if;
  select * into a from record_transcription('11111111-0000-0000-0000-000000000001', 100 * 60);
  if a.used_minutes <> 118 then raise exception 'sum wrong: %', a; end if;
end $$;
select 'ok: free plan counts whole minutes';

do $$ begin
  perform record_transcription('11111111-0000-0000-0000-000000000001', 3 * 60);
  raise exception 'went over the free allowance';
exception when sqlstate 'P0001' then
  if sqlerrm <> 'transcription_limit' then raise; end if;
end $$;
do $$ declare a record; begin
  select * into a from record_transcription('11111111-0000-0000-0000-000000000001', 90);
  if a.used_minutes <> 120 then raise exception 'exactly at the limit should pass: %', a; end if;
end $$;
select 'ok: free plan refuses a recording that goes over, allows up to the limit';

do $$ begin
  insert into transcription_usage (workspace_id, minutes) select workspace_id, 1 from projects limit 1;
  raise exception 'direct insert allowed';
exception when insufficient_privilege then null;
end $$;
do $$ begin
  perform record_transcription('11111111-0000-0000-0000-000000000001', 0);
  raise exception 'zero length allowed';
exception when sqlstate '22023' then null;
end $$;
select 'ok: rows only via record_transcription, bad lengths refused';

-- Paid plan: no limit (plans are set by the service role, not members).
reset role;
insert into workspace_plans (workspace_id, plan, status) select workspace_id, 'pro', 'active' from projects where id = :P1;
set role authenticated;
do $$ declare a record; begin
  select * into a from record_transcription('11111111-0000-0000-0000-000000000001', 120 * 60);
  if a.plan <> 'paid' or a.limit_minutes is not null or a.used_minutes <> 240 then
    raise exception 'paid plan wrong: %', a; end if;
end $$;
select 'ok: paid plan has no limit';

-- An outsider can't read or use another workspace's allowance.
select set_config('request.jwt.claim.sub','bbbbbbbb-0000-0000-0000-000000000002',false);
do $$ begin
  perform transcription_allowance('11111111-0000-0000-0000-000000000001');
  raise exception 'outsider read the allowance';
exception when sqlstate 'P0002' then null;
end $$;
do $$ begin
  if exists (select 1 from transcription_usage) then raise exception 'outsider sees usage'; end if;
end $$;
select 'ok: outsiders get nothing';
