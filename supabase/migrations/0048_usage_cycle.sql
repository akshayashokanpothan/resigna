-- Migration: 0048_usage_cycle
-- Monthly allowances (AI spend, deep runs, transcription minutes) used to reset on the 1st of
-- the calendar month for everyone. They now reset on the workspace's own cycle:
--   * a paid workspace (Pro or Atlas, bought through checkout): every month on the day of its
--     subscription period (the purchase day), counted back from current_period_end;
--   * everyone else (Free, or a Pro trial): every 30 days from the day the workspace was created.
-- workspace_usage_cycle() returns the current cycle for members; the counters use it.

-- Start of the current cycle. Internal: not callable by clients.
create or replace function workspace_cycle_start(p_workspace_id uuid)
returns timestamptz
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_plan record;
  v_created timestamptz;
  v_start timestamptz;
  v_n integer;
begin
  select wp.plan, wp.status, wp.current_period_end into v_plan
  from public.workspace_plans wp where wp.workspace_id = p_workspace_id;

  if v_plan.plan in ('pro', 'atlas') and v_plan.status in ('active', 'past_due', 'canceled')
     and v_plan.current_period_end is not null then
    -- Step back from the period end by whole months until we are at or before now.
    v_n := greatest(0, (extract(year from age(v_plan.current_period_end, now()))::integer * 12
                        + extract(month from age(v_plan.current_period_end, now()))::integer));
    v_start := v_plan.current_period_end - (v_n * interval '1 month');
    while v_start > now() loop
      v_n := v_n + 1;
      v_start := v_plan.current_period_end - (v_n * interval '1 month');
    end loop;
    while v_start + interval '1 month' <= now() loop
      v_n := v_n - 1;
      v_start := v_plan.current_period_end - (v_n * interval '1 month');
    end loop;
    return v_start;
  end if;

  select w.created_at into v_created from public.workspaces w where w.id = p_workspace_id;
  if v_created is null then
    return date_trunc('month', now() at time zone 'utc') at time zone 'utc';
  end if;
  return v_created + (floor(extract(epoch from (now() - v_created)) / 2592000)::integer
                      * interval '30 days');
end;
$$;
revoke all on function workspace_cycle_start(uuid) from public, anon, authenticated;

-- The current cycle, for members (the Usage page).
create or replace function workspace_usage_cycle(p_workspace_id uuid)
returns table (cycle_start timestamptz, cycle_end timestamptz, paid_cycle boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_start timestamptz;
  v_paid boolean;
begin
  if not public.is_workspace_member(p_workspace_id) then
    raise exception 'workspace not found' using errcode = 'P0002';
  end if;
  v_start := public.workspace_cycle_start(p_workspace_id);
  select coalesce(wp.plan in ('pro', 'atlas') and wp.status in ('active', 'past_due', 'canceled')
                  and wp.current_period_end is not null, false) into v_paid
  from (select 1) one
  left join public.workspace_plans wp on wp.workspace_id = p_workspace_id;
  return query select v_start,
    case when v_paid then v_start + interval '1 month' else v_start + interval '30 days' end,
    v_paid;
end;
$$;
revoke all on function workspace_usage_cycle(uuid) from public, anon;
grant execute on function workspace_usage_cycle(uuid) to authenticated;

-- AI spend in the current cycle (the name stays so existing callers keep working).
create or replace function workspace_ai_spend_this_month(p_workspace_id uuid)
returns numeric
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_workspace_member(p_workspace_id) then
    return 0;
  end if;
  return coalesce((
    select sum(r.cost_usd) from public.ai_runs r
    where r.workspace_id = p_workspace_id
      and r.created_at >= public.workspace_cycle_start(p_workspace_id)
  ), 0);
end;
$$;
revoke all on function workspace_ai_spend_this_month(uuid) from public, anon;
grant execute on function workspace_ai_spend_this_month(uuid) to authenticated;

-- Transcription minutes in the current cycle.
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
  v_start timestamptz := public.workspace_cycle_start(v_workspace);
begin
  return query
  select
    case when v_plan = 'free' then 'free' else 'paid' end,
    coalesce((
      select sum(u.minutes)::integer from public.transcription_usage u
      where u.workspace_id = v_workspace and u.created_at >= v_start
    ), 0),
    case when v_plan = 'free' then public.transcription_free_minutes() else null end;
end;
$$;
