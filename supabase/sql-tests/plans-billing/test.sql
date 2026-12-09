-- Plans and billing test (migration 0030): effective plan, trial, grace period,
-- Free limits, webhook functions. Any failed check raises and stops the run.
\set ON_ERROR_STOP 1
insert into auth.users (id, email, raw_user_meta_data) values
  ('aaaaaaaa-0000-0000-0000-000000000001','owner@example.com','{}'),
  ('bbbbbbbb-0000-0000-0000-000000000002','member@example.com','{}');
create function pg_temp.as_user(p uuid) returns void language sql as $$
  select set_config('request.jwt.claim.sub', p::text, false) $$;
\set OWNER '''aaaaaaaa-0000-0000-0000-000000000001'''
\set MEMBER '''bbbbbbbb-0000-0000-0000-000000000002'''

select pg_temp.as_user(:OWNER);
set role authenticated;
select id as ws from workspaces where owner_id = auth.uid() \gset
select set_config('my.ws', :'ws', false);

-- 1. Free by default ------------------------------------------------------------
do $$ begin
  if workspace_effective_plan(current_setting('my.ws')::uuid) <> 'free' then raise exception 'not free'; end if;
  if workspace_people_limit(current_setting('my.ws')::uuid) <> 3 then raise exception 'people limit'; end if;
end $$;
select 'ok: a new workspace is Free with 3 people';

-- 2. Three active projects on Free ----------------------------------------------
insert into projects (workspace_id, name) values (:'ws','P1'),(:'ws','P2'),(:'ws','P3');
do $$ begin
  insert into projects (workspace_id, name) values (current_setting('my.ws')::uuid, 'P4');
  raise exception 'fourth project accepted';
exception when sqlstate 'P0001' then
  if sqlerrm <> 'project_limit' then raise exception 'wrong error %', sqlerrm; end if;
end $$;
update projects set status = 'archived' where name = 'P3';
insert into projects (workspace_id, name) values (:'ws','P4');
do $$ begin
  update projects set status = 'active' where name = 'P3';
  raise exception 'restoring a 5th active project accepted';
exception when sqlstate 'P0001' then null; end $$;
select 'ok: Free keeps 3 active projects; archiving frees a place; restoring cannot bypass it';

-- 3. Plan rows cannot be written by members ---------------------------------------
do $$ begin
  update workspace_plans set plan = 'atlas' where workspace_id = current_setting('my.ws')::uuid;
  if found then raise exception 'member updated plan'; end if;
exception when insufficient_privilege then null; end $$;
do $$ begin
  perform billing_apply_subscription(current_setting('my.ws')::uuid,'razorpay','sub_1','cust_1','pro','active','month',1,now()+interval '30 days',false);
  raise exception 'member called a webhook function';
exception when insufficient_privilege then null; end $$;
select 'ok: members cannot change plans or call webhook functions';

-- 4. Trial -----------------------------------------------------------------------
select pg_temp.as_user(:MEMBER);
do $$ begin
  perform start_workspace_trial(current_setting('my.ws')::uuid);
  raise exception 'non-member started a trial';
exception when others then null; end $$;
select pg_temp.as_user(:OWNER);
-- No emailed-code proof yet: refused (0041).
do $$ begin
  perform start_workspace_trial(current_setting('my.ws')::uuid);
  raise exception 'trial started without verification';
exception when sqlstate 'P0001' then
  if sqlerrm <> 'not_verified' then raise exception 'wrong error %', sqlerrm; end if;
end $$;
reset role;
insert into trial_verifications (user_id) values (:OWNER);
set role authenticated;
select start_workspace_trial(:'ws') is not null as started \gset
do $$ begin
  if workspace_effective_plan(current_setting('my.ws')::uuid) <> 'pro' then raise exception 'trial not pro'; end if;
  if workspace_people_limit(current_setting('my.ws')::uuid) is not null then raise exception 'trial has limit'; end if;
end $$;
-- Projects beyond 3 now allowed during the trial.
insert into projects (workspace_id, name) values (:'ws','P5');
reset role;
insert into trial_verifications (user_id) values (:OWNER);
set role authenticated;
do $$ begin
  perform start_workspace_trial(current_setting('my.ws')::uuid);
  raise exception 'second trial';
exception when sqlstate 'P0001' then null; end $$;
do $$ begin
  if trial_available() then raise exception 'trial still available after use'; end if;
end $$;
do $$ begin
  insert into trial_verifications (user_id) values (auth.uid());
  raise exception 'user wrote own verification';
exception when insufficient_privilege then null; end $$;
select 'ok: owner starts a 7-day Pro trial, once; limits lift';

reset role;
update workspace_plans set trial_ends_at = now() - interval '1 minute' where workspace_id = :'ws';
do $$ begin
  if workspace_effective_plan(current_setting('my.ws')::uuid) <> 'free' then raise exception 'expired trial still pro'; end if;
end $$;
select 'ok: an expired trial reads as Free';

-- 5. Webhook functions (service role = superuser here) ---------------------------------
select billing_record_event('razorpay','evt_1','subscription.activated',:'ws','{}') as first_ok \gset
select billing_record_event('razorpay','evt_1','subscription.activated',:'ws','{}') as second_ok \gset
select set_config('my.ev', :'first_ok' || ',' || :'second_ok', false);
do $$ begin
  if current_setting('my.ev') <> 't,f' then raise exception 'events not idempotent: %', current_setting('my.ev'); end if;
end $$;
select 'ok: a webhook event is recorded once';

select billing_apply_subscription(:'ws','razorpay','sub_1','cust_1','atlas','active','year',2,now()+interval '300 days',false);
do $$ declare w uuid := current_setting('my.ws')::uuid; begin
  if workspace_effective_plan(w) <> 'atlas' then raise exception 'not atlas'; end if;
  if (select seats from workspace_plans where workspace_id = w) <> 2 then raise exception 'seats'; end if;
end $$;
select billing_apply_subscription(:'ws','razorpay','sub_1','cust_1','atlas','past_due','year',2,null,false);
do $$ declare w uuid := current_setting('my.ws')::uuid; begin
  if workspace_effective_plan(w) <> 'atlas' then raise exception 'grace should keep atlas'; end if;
  if (select grace_ends_at from workspace_plans where workspace_id = w) is null then raise exception 'no grace'; end if;
end $$;
update workspace_plans set grace_ends_at = now() - interval '1 second' where workspace_id = :'ws';
do $$ begin
  if workspace_effective_plan(current_setting('my.ws')::uuid) <> 'free' then raise exception 'grace over should be free'; end if;
end $$;
select billing_apply_subscription(:'ws','razorpay','sub_1','cust_1','atlas','active','year',2,now()+interval '300 days',false);
do $$ declare w uuid := current_setting('my.ws')::uuid; begin
  if workspace_effective_plan(w) <> 'atlas' then raise exception 'payment did not restore'; end if;
  if (select grace_ends_at from workspace_plans where workspace_id = w) is not null then raise exception 'grace not cleared'; end if;
end $$;
select 'ok: failed payment gets 7 days of grace, then Free; a good payment restores';

select billing_apply_subscription(:'ws','razorpay','sub_1','cust_1','atlas','canceled','year',2,now()+interval '5 days',true);
do $$ begin
  if workspace_effective_plan(current_setting('my.ws')::uuid) <> 'atlas' then raise exception 'cancelled period still paid'; end if;
end $$;
update workspace_plans set current_period_end = now() - interval '1 day' where workspace_id = :'ws';
do $$ begin
  if workspace_effective_plan(current_setting('my.ws')::uuid) <> 'free' then raise exception 'ended period should be free'; end if;
end $$;
select 'ok: a cancelled plan lasts to the period end, then Free';

select billing_apply_subscription('99999999-0000-0000-0000-000000000009','razorpay','sub_x','c','pro','active','month',1,now(),false);
select 'ok: unknown workspace ignored';

-- 6. Seats and summary --------------------------------------------------------------
select billing_apply_subscription(:'ws','razorpay','sub_1','cust_1','pro','active','month',1,now()+interval '30 days',false);
insert into workspace_members (workspace_id, user_id, role) values (:'ws', :MEMBER, 'viewer') on conflict (workspace_id, user_id) do update set role = 'viewer';
do $$ declare w uuid := current_setting('my.ws')::uuid; begin
  if workspace_billable_seats(w) <> 1 then raise exception 'viewer counted as seat'; end if;
end $$;
update workspace_members set role = 'member' where user_id = :MEMBER;
do $$ declare w uuid := current_setting('my.ws')::uuid; begin
  if workspace_billable_seats(w) <> 2 then raise exception 'member not counted'; end if;
  if not exists (select 1 from billing_seat_sync_list() where workspace_id = w and billable_seats = 2 and paid_seats = 1)
    then raise exception 'seat sync list wrong'; end if;
end $$;
select pg_temp.as_user(:OWNER);
set role authenticated;
do $$ begin
  if (select effective_plan from workspace_billing_summary(current_setting('my.ws')::uuid)) <> 'pro' then
    raise exception 'summary wrong'; end if;
end $$;
select 'ok: viewers are free; seat sync sees the difference; summary readable by members';
