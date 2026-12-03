-- Migration: 0030_plans_billing
-- Roadmap Phase 8c: plans (Free, Pro, Atlas), the 7-day Pro trial, subscription
-- state kept by the payment provider's webhooks (Razorpay), and the Free limits.
--
--   1. workspace_plans.plan becomes free | pro | atlas (the old 'paid' means pro).
--      New columns hold the subscription state. Only the service role writes them.
--   2. workspace_effective_plan(): what a workspace gets right now. A trial that
--      ran out, a payment that stayed failed past its 7-day grace, or a cancelled
--      period that ended all read as Free. No data is deleted.
--   3. Limits follow the effective plan: people (3 on Free), active projects (3 on
--      Free) and transcription minutes (120 a month on Free).
--   4. workspace_billing_summary(), start_workspace_trial() for members and owners.
--   5. billing_events: every webhook, once (idempotent). Service role only.
--   6. Service-role functions the webhook uses to record state.
--
-- Plan details: /mnt/project-files/roadmap/phase8-plan.md, "Pricing decision".

-- 1. The plan row -------------------------------------------------------------

alter table workspace_plans drop constraint if exists workspace_plans_plan_check;
update workspace_plans set plan = 'pro' where plan = 'paid';
alter table workspace_plans
  add constraint workspace_plans_plan_check check (plan in ('free', 'pro', 'atlas'));

alter table workspace_plans
  add column if not exists status text not null default 'none',
  add column if not exists billing_interval text,
  add column if not exists seats integer,
  add column if not exists trial_ends_at timestamptz,
  add column if not exists trial_used boolean not null default false,
  add column if not exists current_period_end timestamptz,
  add column if not exists grace_ends_at timestamptz,
  add column if not exists cancel_at_period_end boolean not null default false,
  add column if not exists provider text,
  add column if not exists provider_customer_id text,
  add column if not exists provider_subscription_id text;

alter table workspace_plans drop constraint if exists workspace_plans_status_check;
alter table workspace_plans
  add constraint workspace_plans_status_check
  check (status in ('none', 'trialing', 'active', 'past_due', 'canceled'));
alter table workspace_plans drop constraint if exists workspace_plans_interval_check;
alter table workspace_plans
  add constraint workspace_plans_interval_check
  check (billing_interval is null or billing_interval in ('month', 'year'));

-- Workspaces that were set to the old 'paid' by hand count as active.
update workspace_plans set status = 'active' where plan = 'pro' and status = 'none';

create unique index if not exists workspace_plans_subscription_idx
  on workspace_plans (provider, provider_subscription_id)
  where provider_subscription_id is not null;

-- 2. What a workspace gets right now ----------------------------------------------

create or replace function workspace_effective_plan(p_workspace_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select case
      when wp.plan = 'free' then 'free'
      when wp.status = 'trialing' and coalesce(wp.trial_ends_at, now()) <= now() then 'free'
      when wp.status = 'past_due' and coalesce(wp.grace_ends_at, now()) <= now() then 'free'
      when wp.status = 'canceled' and coalesce(wp.current_period_end, now()) <= now() then 'free'
      when wp.status = 'none' then 'free'
      else wp.plan
    end
    from public.workspace_plans wp where wp.workspace_id = p_workspace_id
  ), 'free');
$$;
revoke all on function workspace_effective_plan(uuid) from public, anon;
grant execute on function workspace_effective_plan(uuid) to authenticated;

-- People who are charged for: everyone except viewers.
create or replace function workspace_billable_seats(p_workspace_id uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer from public.workspace_members m
  where m.workspace_id = p_workspace_id and m.role <> 'viewer';
$$;
revoke all on function workspace_billable_seats(uuid) from public, anon, authenticated;

-- 3. Limits follow the effective plan -----------------------------------------------

create or replace function workspace_people_limit(p_workspace_id uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select case when public.workspace_effective_plan(p_workspace_id) = 'free' then 3 else null end;
$$;

create or replace function transcription_allowance(p_project_id uuid)
returns table (plan text, used_minutes integer, limit_minutes integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_workspace uuid := public.transcription_workspace(p_project_id);
  v_plan text := public.workspace_effective_plan(v_workspace);
begin
  return query
  select
    case when v_plan = 'free' then 'free' else 'paid' end,
    coalesce((
      select sum(u.minutes)::integer from public.transcription_usage u
      where u.workspace_id = v_workspace
        and u.created_at >= date_trunc('month', now() at time zone 'utc') at time zone 'utc'
    ), 0),
    case when v_plan = 'free' then public.transcription_free_minutes() else null end;
end;
$$;

-- Free workspaces keep 3 active projects. Archiving or trashing one frees a place.
create or replace function enforce_project_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Only when the project becomes active: a new one, or one restored from archive or trash.
  if new.status = 'active' and new.deleted_at is null
     and (tg_op = 'INSERT' or old.status <> 'active' or old.deleted_at is not null)
     and public.workspace_effective_plan(new.workspace_id) = 'free'
     and (select count(*) from public.projects p
          where p.workspace_id = new.workspace_id and p.status = 'active' and p.deleted_at is null
            and p.id <> new.id) >= 3 then
    raise exception 'project_limit' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
revoke all on function enforce_project_limit() from public, anon, authenticated;

drop trigger if exists projects_enforce_limit on projects;
create trigger projects_enforce_limit
  before insert or update of status, deleted_at on projects
  for each row execute function enforce_project_limit();

-- 4. Reading the plan, starting the trial -------------------------------------------

create or replace function workspace_billing_summary(p_workspace_id uuid)
returns table (
  plan text, effective_plan text, status text, billing_interval text,
  billable_seats integer, paid_seats integer, trial_ends_at timestamptz,
  trial_used boolean, current_period_end timestamptz, grace_ends_at timestamptz,
  cancel_at_period_end boolean, active_projects integer, people integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_workspace_member(p_workspace_id) then
    raise exception 'workspace not found' using errcode = 'P0002';
  end if;
  return query
  select coalesce(wp.plan, 'free'), public.workspace_effective_plan(p_workspace_id),
         coalesce(wp.status, 'none'), wp.billing_interval,
         public.workspace_billable_seats(p_workspace_id), wp.seats,
         wp.trial_ends_at, coalesce(wp.trial_used, false), wp.current_period_end,
         wp.grace_ends_at, coalesce(wp.cancel_at_period_end, false),
         (select count(*)::integer from public.projects p
          where p.workspace_id = p_workspace_id and p.status = 'active' and p.deleted_at is null),
         public.workspace_people_count(p_workspace_id)
  from (select 1) one
  left join public.workspace_plans wp on wp.workspace_id = p_workspace_id;
end;
$$;
revoke all on function workspace_billing_summary(uuid) from public, anon;
grant execute on function workspace_billing_summary(uuid) to authenticated;

-- The owner starts the 7-day Pro trial: no card, once per workspace.
create or replace function start_workspace_trial(p_workspace_id uuid)
returns timestamptz
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_ends timestamptz := now() + interval '7 days';
begin
  if public.workspace_role(p_workspace_id) is distinct from 'owner' then
    raise exception 'only the workspace owner can start a trial' using errcode = '42501';
  end if;
  if exists (select 1 from public.workspace_plans where workspace_id = p_workspace_id and trial_used) then
    raise exception 'trial_used' using errcode = 'P0001';
  end if;
  if public.workspace_effective_plan(p_workspace_id) <> 'free' then
    raise exception 'already_paid' using errcode = 'P0001';
  end if;
  insert into public.workspace_plans (workspace_id, plan, status, trial_ends_at, trial_used)
  values (p_workspace_id, 'pro', 'trialing', v_ends, true)
  on conflict (workspace_id) do update
    set plan = 'pro', status = 'trialing', trial_ends_at = v_ends, trial_used = true;
  return v_ends;
end;
$$;
revoke all on function start_workspace_trial(uuid) from public, anon;
grant execute on function start_workspace_trial(uuid) to authenticated;

-- 5. Webhook log ------------------------------------------------------------------

create table if not exists billing_events (
  id           uuid primary key default gen_random_uuid(),
  provider     text not null,
  event_id     text not null,
  event_type   text not null,
  workspace_id uuid references workspaces(id) on delete set null,
  payload      jsonb not null,
  received_at  timestamptz not null default now(),
  unique (provider, event_id)
);
alter table billing_events enable row level security;
-- No policy: members cannot read it; the service role bypasses RLS.
revoke all on billing_events from anon, authenticated;

-- 6. Service-role functions for the webhook -----------------------------------------

-- Records an event once. Returns false when it was already seen.
create or replace function billing_record_event(
  p_provider text, p_event_id text, p_event_type text, p_workspace_id uuid, p_payload jsonb
)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  insert into public.billing_events (provider, event_id, event_type, workspace_id, payload)
  values (p_provider, p_event_id, p_event_type, p_workspace_id, p_payload)
  on conflict (provider, event_id) do nothing;
  return found;
end;
$$;

-- Applies a subscription's state. A payment that fails starts a 7-day grace; a
-- good payment clears it. Workspaces that no longer exist are ignored.
create or replace function billing_apply_subscription(
  p_workspace_id uuid, p_provider text, p_subscription_id text, p_customer_id text,
  p_plan text, p_status text, p_interval text, p_seats integer,
  p_period_end timestamptz, p_cancel_at_period_end boolean
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if p_plan not in ('pro', 'atlas') or p_status not in ('active', 'past_due', 'canceled') then
    raise exception 'invalid plan or status' using errcode = '22023';
  end if;
  if not exists (select 1 from public.workspaces where id = p_workspace_id) then return; end if;
  insert into public.workspace_plans as wp
    (workspace_id, plan, status, billing_interval, seats, current_period_end,
     cancel_at_period_end, provider, provider_customer_id, provider_subscription_id,
     grace_ends_at, trial_used)
  values
    (p_workspace_id, p_plan, p_status, p_interval, p_seats, p_period_end,
     coalesce(p_cancel_at_period_end, false), p_provider, p_customer_id, p_subscription_id,
     case when p_status = 'past_due' then now() + interval '7 days' end, true)
  on conflict (workspace_id) do update set
    plan = excluded.plan,
    status = excluded.status,
    billing_interval = coalesce(excluded.billing_interval, wp.billing_interval),
    seats = coalesce(excluded.seats, wp.seats),
    current_period_end = coalesce(excluded.current_period_end, wp.current_period_end),
    -- null from the webhook keeps what the owner chose; only the cancel route sets it.
    cancel_at_period_end = coalesce(p_cancel_at_period_end, wp.cancel_at_period_end),
    provider = excluded.provider,
    provider_customer_id = coalesce(excluded.provider_customer_id, wp.provider_customer_id),
    provider_subscription_id = excluded.provider_subscription_id,
    trial_ends_at = null,
    grace_ends_at = case
      when excluded.status = 'past_due' then coalesce(wp.grace_ends_at, now() + interval '7 days')
      else null end,
    trial_used = true;
end;
$$;

-- Workspaces with a live subscription, for the seat sync.
create or replace function billing_seat_sync_list()
returns table (workspace_id uuid, provider_subscription_id text, paid_seats integer, billable_seats integer)
language sql
stable
security definer
set search_path = ''
as $$
  select wp.workspace_id, wp.provider_subscription_id, wp.seats,
         greatest(1, public.workspace_billable_seats(wp.workspace_id))
  from public.workspace_plans wp
  where wp.provider_subscription_id is not null and wp.status in ('active', 'past_due');
$$;

create or replace function billing_set_seats(p_workspace_id uuid, p_seats integer)
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  update public.workspace_plans set seats = p_seats where workspace_id = p_workspace_id;
$$;

-- The owner chose to stop (or resume) renewal at the end of the paid period.
create or replace function billing_set_cancel(p_workspace_id uuid, p_cancel boolean)
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  update public.workspace_plans set cancel_at_period_end = p_cancel where workspace_id = p_workspace_id;
$$;

revoke all on function billing_set_cancel(uuid, boolean) from public, anon, authenticated;
revoke all on function billing_record_event(text, text, text, uuid, jsonb) from public, anon, authenticated;
revoke all on function billing_apply_subscription(uuid, text, text, text, text, text, text, integer, timestamptz, boolean) from public, anon, authenticated;
revoke all on function billing_seat_sync_list() from public, anon, authenticated;
revoke all on function billing_set_seats(uuid, integer) from public, anon, authenticated;
