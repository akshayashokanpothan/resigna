-- Usage cycle test (migration 0048): free workspaces count 30-day cycles from creation, paid
-- workspaces count monthly cycles back from the subscription period end.
-- Every check prints ok; any failed check raises and stops the run.
\set ON_ERROR_STOP 1
insert into auth.users (id, email) values ('aaaaaaaa-0000-0000-0000-000000000001','owner@example.com');
select set_config('request.jwt.claim.sub','aaaaaaaa-0000-0000-0000-000000000001',false);
set role authenticated;

reset role;
update workspaces set created_at = now() - interval '65 days' where owner_id = 'aaaaaaaa-0000-0000-0000-000000000001';
select set_config('request.jwt.claim.sub','aaaaaaaa-0000-0000-0000-000000000001',false);
set role authenticated;

do $$ declare w uuid; c record; begin
  select id into w from workspaces where owner_id = auth.uid();
  -- Free, created 65 days ago: third 30-day cycle began 5 days ago.
  select * into c from workspace_usage_cycle(w);
  if c.paid_cycle or abs(extract(epoch from (now() - c.cycle_start)) - 5 * 86400) > 5 then
    raise exception 'free cycle start wrong: %', c; end if;
  if c.cycle_end <> c.cycle_start + interval '30 days' then raise exception 'free end wrong'; end if;
end $$;
select 'ok: free cycle counts 30 days from creation';

reset role;
insert into workspace_plans (workspace_id, plan, status, billing_interval, current_period_end)
  select id, 'pro', 'active', 'month', now() + interval '12 days'
  from workspaces where owner_id = 'aaaaaaaa-0000-0000-0000-000000000001'
  on conflict (workspace_id) do update set plan = 'pro', status = 'active',
    billing_interval = 'month', current_period_end = now() + interval '12 days';
select set_config('request.jwt.claim.sub','aaaaaaaa-0000-0000-0000-000000000001',false);
set role authenticated;
do $$ declare w uuid; c record; begin
  select id into w from workspaces where owner_id = auth.uid();
  select * into c from workspace_usage_cycle(w);
  if not c.paid_cycle then raise exception 'paid flag missing'; end if;
  -- Period ends in 12 days, so the cycle began 18 days ago and ends in 12.
  if abs(extract(epoch from (c.cycle_end - now())) - 12 * 86400) > 2 * 86400 then
    raise exception 'monthly paid end wrong: %', c; end if;
end $$;
select 'ok: monthly paid cycle follows the period end';

reset role;
update workspace_plans set billing_interval = 'year', current_period_end = now() + interval '11 months 20 days'
  where workspace_id = (select id from workspaces where owner_id = 'aaaaaaaa-0000-0000-0000-000000000001');
select set_config('request.jwt.claim.sub','aaaaaaaa-0000-0000-0000-000000000001',false);
set role authenticated;
do $$ declare w uuid; c record; begin
  select id into w from workspaces where owner_id = auth.uid();
  select * into c from workspace_usage_cycle(w);
  -- Yearly: monthly cycles still, anchored on the purchase day (20 days from now).
  if abs(extract(epoch from (c.cycle_end - now())) - 20 * 86400) > 2 * 86400 then
    raise exception 'yearly paid end wrong: %', c; end if;
end $$;
select 'ok: yearly plans still reset monthly on the purchase day';

do $$ begin
  perform workspace_cycle_start((select id from workspaces limit 1));
  raise exception 'clients can call the internal function';
exception when insufficient_privilege then null; end $$;
select 'ok: the internal cycle function is not callable by clients';
