-- Platform admin: audit log, customers, billing, AI usage, support and system health.
-- Every function is security definer, re-checks is_platform_admin(), and every change an admin
-- makes writes one row to admin_audit_log in the same transaction.

create table if not exists public.admin_audit_log (
  id           uuid primary key default gen_random_uuid(),
  at           timestamptz not null default now(),
  admin_id     uuid,
  admin_email  text,
  action       text not null,
  target_type  text not null,
  target_id    text,
  workspace_id uuid,
  reason       text,
  detail       jsonb not null default '{}'::jsonb
);
create index if not exists admin_audit_log_at_idx on public.admin_audit_log (at desc);
create index if not exists admin_audit_log_ws_idx on public.admin_audit_log (workspace_id, at desc);
alter table public.admin_audit_log enable row level security;
revoke all on public.admin_audit_log from anon, authenticated;

create table if not exists public.platform_workspace_locks (
  workspace_id uuid primary key references public.workspaces (id) on delete cascade,
  reason       text not null,
  locked_at    timestamptz not null default now(),
  locked_by    uuid
);
alter table public.platform_workspace_locks enable row level security;
revoke all on public.platform_workspace_locks from anon, authenticated;
grant select on public.platform_workspace_locks to authenticated;
-- Members can see whether their own workspace is locked (the app shows a notice); nothing else.
drop policy if exists platform_workspace_locks_member_read on public.platform_workspace_locks;
create policy platform_workspace_locks_member_read on public.platform_workspace_locks
  for select to authenticated
  using (exists (
    select 1 from public.workspace_members m
    where m.workspace_id = platform_workspace_locks.workspace_id and m.user_id = (select auth.uid())
  ));

-- Internal: one audit row. Not callable by clients.
create or replace function public.admin_log(
  p_action text, p_target_type text, p_target_id text, p_workspace uuid, p_reason text, p_detail jsonb
) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.admin_audit_log (admin_id, admin_email, action, target_type, target_id, workspace_id, reason, detail)
  values ((select auth.uid()), (select u.email::text from auth.users u where u.id = (select auth.uid())),
          p_action, p_target_type, p_target_id, p_workspace, p_reason, coalesce(p_detail, '{}'::jsonb));
end;
$$;
revoke all on function public.admin_log(text, text, text, uuid, text, jsonb) from public, anon, authenticated;

-- For actions done in server code (an email reply, disabling an account): admin-checked log entry.
create or replace function public.admin_note_action(
  p_action text, p_target_type text, p_target_id text, p_workspace uuid, p_reason text, p_detail jsonb
) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_platform_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  perform public.admin_log(p_action, p_target_type, p_target_id, p_workspace, p_reason, p_detail);
end;
$$;
revoke all on function public.admin_note_action(text, text, text, uuid, text, jsonb) from public, anon;
grant execute on function public.admin_note_action(text, text, text, uuid, text, jsonb) to authenticated;

create or replace function public.admin_audit_list(p_limit integer)
returns table (at timestamptz, admin_email text, action text, target_type text, target_id text,
               workspace_id uuid, workspace_name text, reason text, detail jsonb)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_platform_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  return query
    select a.at, a.admin_email, a.action, a.target_type, a.target_id, a.workspace_id, w.name, a.reason, a.detail
    from public.admin_audit_log a left join public.workspaces w on w.id = a.workspace_id
    order by a.at desc limit least(greatest(p_limit, 1), 500);
end;
$$;

-- Customers: one row per workspace.
create or replace function public.admin_customers(p_search text, p_plan text)
returns table (
  workspace_id uuid, name text, owner_email text, plan text, status text, billing_interval text,
  seats integer, members bigint, trial_ends_at timestamptz, current_period_end timestamptz,
  ai_runs_30d bigint, ai_cost_30d numeric, last_active timestamptz, created_at timestamptz, locked boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_platform_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  return query
    select w.id, w.name, ou.email::text, coalesce(p.plan, 'free'), coalesce(p.status, 'none'), p.billing_interval,
           p.seats,
           (select count(*) from public.workspace_members m where m.workspace_id = w.id),
           p.trial_ends_at, p.current_period_end,
           (select count(*) from public.ai_runs r where r.workspace_id = w.id and r.created_at >= now() - interval '30 days'),
           (select coalesce(sum(r.cost_usd), 0) from public.ai_runs r where r.workspace_id = w.id and r.created_at >= now() - interval '30 days'),
           greatest(
             (select max(r.created_at) from public.ai_runs r where r.workspace_id = w.id),
             (select max(e.created_at) from public.analytics_events e
               where e.user_id in (select m.user_id from public.workspace_members m where m.workspace_id = w.id))),
           w.created_at,
           exists (select 1 from public.platform_workspace_locks l where l.workspace_id = w.id)
    from public.workspaces w
    left join public.workspace_plans p on p.workspace_id = w.id
    left join auth.users ou on ou.id = w.owner_id
    where (p_search is null or p_search = '' or w.name ilike '%' || p_search || '%' or ou.email ilike '%' || p_search || '%')
      and (p_plan is null or p_plan = '' or coalesce(p.plan, 'free') = p_plan)
    order by w.created_at desc
    limit 500;
end;
$$;

create or replace function public.admin_customer_detail(p_workspace uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare v jsonb;
begin
  if not public.is_platform_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  select jsonb_build_object(
    'workspace', (select jsonb_build_object('id', w.id, 'name', w.name, 'created_at', w.created_at, 'owner_email', ou.email)
                  from public.workspaces w left join auth.users ou on ou.id = w.owner_id where w.id = p_workspace),
    'plan', (select to_jsonb(p) - 'provider_customer_id' - 'provider_subscription_id' from public.workspace_plans p where p.workspace_id = p_workspace),
    'lock', (select to_jsonb(l) from public.platform_workspace_locks l where l.workspace_id = p_workspace),
    'ai_settings', (select jsonb_build_object('ai_enabled', s.ai_enabled, 'monthly_cap_usd', s.monthly_cap_usd,
                           'early_access_ai', s.early_access_ai, 'deep_mode', s.deep_mode)
                    from public.workspace_ai_settings s where s.workspace_id = p_workspace),
    'members', coalesce((select jsonb_agg(jsonb_build_object('user_id', m.user_id, 'email', u.email,
                  'name', coalesce(u.raw_user_meta_data ->> 'full_name', u.raw_user_meta_data ->> 'name'),
                  'role', m.role, 'joined_at', m.joined_at, 'last_sign_in_at', u.last_sign_in_at) order by m.joined_at)
                from public.workspace_members m join auth.users u on u.id = m.user_id where m.workspace_id = p_workspace), '[]'::jsonb),
    'ai', (select jsonb_build_object('runs', count(*), 'failed', count(*) filter (where status = 'failed'),
                  'cost_usd', coalesce(sum(cost_usd), 0))
           from public.ai_runs where workspace_id = p_workspace and created_at >= now() - interval '30 days'),
    'transcription_minutes', (select coalesce(sum(minutes), 0) from public.transcription_usage
                              where workspace_id = p_workspace and created_at >= now() - interval '30 days'),
    'projects', (select count(*) from public.projects where workspace_id = p_workspace),
    'reports', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'ref', r.ref_number, 'title', r.title,
                  'status', r.status, 'priority', r.priority, 'created_at', r.created_at) order by r.created_at desc)
                from (select * from public.issue_reports where workspace_id = p_workspace order by created_at desc limit 10) r), '[]'::jsonb),
    'events', coalesce((select jsonb_agg(jsonb_build_object('type', event_type, 'at', received_at) order by received_at desc)
                from (select * from public.billing_events where workspace_id = p_workspace order by received_at desc limit 12) b), '[]'::jsonb),
    'audit', coalesce((select jsonb_agg(jsonb_build_object('at', a.at, 'admin', a.admin_email, 'action', a.action, 'reason', a.reason) order by a.at desc)
                from (select * from public.admin_audit_log where workspace_id = p_workspace order by at desc limit 10) a), '[]'::jsonb)
  ) into v;
  return v;
end;
$$;

create or replace function public.admin_set_workspace_lock(p_workspace uuid, p_lock boolean, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_platform_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_reason is null or char_length(btrim(p_reason)) < 3 then raise exception 'A reason is required'; end if;
  if p_lock then
    insert into public.platform_workspace_locks (workspace_id, reason, locked_by)
    values (p_workspace, btrim(p_reason), (select auth.uid()))
    on conflict (workspace_id) do update set reason = excluded.reason, locked_at = now(), locked_by = excluded.locked_by;
  else
    delete from public.platform_workspace_locks where workspace_id = p_workspace;
  end if;
  perform public.admin_log(case when p_lock then 'workspace.lock' else 'workspace.unlock' end, 'workspace',
                           p_workspace::text, p_workspace, btrim(p_reason), '{}'::jsonb);
end;
$$;

create or replace function public.admin_extend_trial(p_workspace uuid, p_days integer, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v public.workspace_plans;
begin
  if not public.is_platform_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_reason is null or char_length(btrim(p_reason)) < 3 then raise exception 'A reason is required'; end if;
  if p_days < 1 or p_days > 90 then raise exception 'Days must be 1 to 90'; end if;
  select * into v from public.workspace_plans where workspace_id = p_workspace;
  if not found then raise exception 'No plan row for this workspace'; end if;
  if v.status in ('active', 'past_due') and v.provider_subscription_id is not null then
    raise exception 'This workspace pays through a subscription; change it in the payment provider';
  end if;
  update public.workspace_plans
     set trial_ends_at = greatest(coalesce(trial_ends_at, now()), now()) + make_interval(days => p_days),
         status = 'trialing',
         plan = case when plan = 'free' then 'pro' else plan end,
         updated_at = now()
   where workspace_id = p_workspace;
  perform public.admin_log('plan.extend_trial', 'workspace', p_workspace::text, p_workspace, btrim(p_reason),
                           jsonb_build_object('days', p_days, 'was_plan', v.plan, 'was_status', v.status));
end;
$$;

create or replace function public.admin_set_plan(p_workspace uuid, p_plan text, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v public.workspace_plans;
begin
  if not public.is_platform_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_reason is null or char_length(btrim(p_reason)) < 3 then raise exception 'A reason is required'; end if;
  if p_plan not in ('free', 'pro', 'atlas') then raise exception 'Unknown plan'; end if;
  select * into v from public.workspace_plans where workspace_id = p_workspace;
  if not found then raise exception 'No plan row for this workspace'; end if;
  if v.status in ('active', 'past_due') and v.provider_subscription_id is not null then
    raise exception 'This workspace pays through a subscription; change it in the payment provider';
  end if;
  update public.workspace_plans
     set plan = p_plan,
         status = case when p_plan = 'free' then 'none' else 'active' end,
         trial_ends_at = case when p_plan = 'free' then null else trial_ends_at end,
         updated_at = now()
   where workspace_id = p_workspace;
  perform public.admin_log('plan.set', 'workspace', p_workspace::text, p_workspace, btrim(p_reason),
                           jsonb_build_object('from', v.plan, 'to', p_plan));
end;
$$;

-- Billing: estimated monthly revenue from seats x list price (Pro 799, Atlas 1499, yearly = 10/12).
create or replace function public.admin_billing_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare v jsonb;
begin
  if not public.is_platform_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  with paying as (
    select p.workspace_id, p.plan, p.seats, p.billing_interval,
           coalesce(p.seats, 1) * case p.plan when 'pro' then 799 when 'atlas' then 1499 else 0 end
             * case when p.billing_interval = 'year' then 10.0 / 12 else 1 end as mrr
    from public.workspace_plans p
    where p.status = 'active' and p.plan <> 'free'
  )
  select jsonb_build_object(
    'mrr_inr', coalesce((select round(sum(mrr)) from paying), 0),
    'active', (select count(*) from paying),
    'trialing', (select count(*) from public.workspace_plans where status = 'trialing'),
    'past_due', (select count(*) from public.workspace_plans where status = 'past_due'),
    'canceled', (select count(*) from public.workspace_plans where status = 'canceled'),
    'cancel_at_period_end', (select count(*) from public.workspace_plans where cancel_at_period_end and status = 'active'),
    'by_plan', coalesce((select jsonb_agg(jsonb_build_object('plan', plan, 'count', c, 'mrr', m))
                         from (select plan, count(*) c, round(sum(mrr)) m from paying group by plan) x), '[]'::jsonb),
    'trials_ending', coalesce((select jsonb_agg(jsonb_build_object('workspace_id', p.workspace_id, 'name', w.name, 'ends', p.trial_ends_at) order by p.trial_ends_at)
                               from public.workspace_plans p join public.workspaces w on w.id = p.workspace_id
                               where p.status = 'trialing' and p.trial_ends_at <= now() + interval '7 days'), '[]'::jsonb),
    'events', coalesce((select jsonb_agg(jsonb_build_object('at', e.received_at, 'type', e.event_type, 'workspace_id', e.workspace_id,
                          'name', w.name,
                          'amount_inr', case when (e.payload #>> '{payload,payment,entity,amount}') ~ '^[0-9]+$'
                                             then (e.payload #>> '{payload,payment,entity,amount}')::numeric / 100 end) order by e.received_at desc)
                        from (select * from public.billing_events order by received_at desc limit 40) e
                        left join public.workspaces w on w.id = e.workspace_id), '[]'::jsonb)
  ) into v;
  return v;
end;
$$;

create or replace function public.admin_ai_overview(p_days integer)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare v jsonb; v_from timestamptz := now() - make_interval(days => p_days);
begin
  if not public.is_platform_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  select jsonb_build_object(
    'runs', (select count(*) from public.ai_runs where created_at >= v_from),
    'failed', (select count(*) from public.ai_runs where created_at >= v_from and status = 'failed'),
    'cost_usd', (select coalesce(sum(cost_usd), 0) from public.ai_runs where created_at >= v_from),
    'minutes', (select coalesce(sum(minutes), 0) from public.transcription_usage where created_at >= v_from),
    'by_provider', coalesce((select jsonb_agg(t order by t.runs desc) from (
        select provider, model, count(*) as runs, count(*) filter (where status = 'failed') as failed,
               coalesce(sum(cost_usd), 0) as cost_usd
        from public.ai_runs where created_at >= v_from group by provider, model) t), '[]'::jsonb),
    'by_task', coalesce((select jsonb_agg(t order by t.runs desc) from (
        select task, count(*) as runs, count(*) filter (where status = 'failed') as failed
        from public.ai_runs where created_at >= v_from group by task order by count(*) desc limit 10) t), '[]'::jsonb),
    'by_workspace', coalesce((select jsonb_agg(t order by t.cost_usd desc, t.runs desc) from (
        select r.workspace_id, w.name, count(*) as runs, coalesce(sum(r.cost_usd), 0) as cost_usd,
               s.monthly_cap_usd, s.ai_enabled
        from public.ai_runs r join public.workspaces w on w.id = r.workspace_id
        left join public.workspace_ai_settings s on s.workspace_id = r.workspace_id
        where r.created_at >= v_from group by r.workspace_id, w.name, s.monthly_cap_usd, s.ai_enabled
        order by coalesce(sum(r.cost_usd), 0) desc, count(*) desc limit 15) t), '[]'::jsonb),
    'daily', coalesce((select jsonb_agg(jsonb_build_object('d', g.d, 'runs', coalesce(x.n, 0), 'cost', coalesce(x.c, 0)) order by g.d)
        from generate_series(current_date - (p_days - 1), current_date, interval '1 day') as g (d)
        left join (select created_at::date as d, count(*) as n, sum(cost_usd) as c from public.ai_runs
                   where created_at >= v_from group by 1) x on x.d = g.d::date), '[]'::jsonb),
    'failures', coalesce((select jsonb_agg(t order by t.created_at desc) from (
        select r.created_at, r.task, r.provider, left(coalesce(r.error_message, ''), 160) as error, w.name as workspace
        from public.ai_runs r left join public.workspaces w on w.id = r.workspace_id
        where r.status = 'failed' and r.created_at >= v_from order by r.created_at desc limit 10) t), '[]'::jsonb)
  ) into v;
  return v;
end;
$$;

create or replace function public.admin_set_workspace_ai(p_workspace uuid, p_enabled boolean, p_cap numeric, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_platform_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_reason is null or char_length(btrim(p_reason)) < 3 then raise exception 'A reason is required'; end if;
  if p_cap is null or p_cap < 0 then raise exception 'A monthly cap of zero or more is required'; end if;
  update public.workspace_ai_settings
     set ai_enabled = p_enabled, monthly_cap_usd = p_cap, updated_at = now(),
         enabled_at = case when p_enabled then coalesce(enabled_at, now()) else enabled_at end
   where workspace_id = p_workspace;
  if not found then raise exception 'This workspace has no AI settings yet'; end if;
  perform public.admin_log('ai.settings', 'workspace', p_workspace::text, p_workspace, btrim(p_reason),
                           jsonb_build_object('enabled', p_enabled, 'monthly_cap_usd', p_cap));
end;
$$;

-- Support inbox
create or replace function public.admin_issue_reports(p_status text)
returns table (id uuid, ref_number bigint, title text, description text, category text, priority text, status text,
               page_url text, release_channel text, created_at timestamptz, reporter_email text, workspace_id uuid,
               workspace_name text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_platform_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  return query
    select r.id, r.ref_number, r.title, r.description, r.category, r.priority, r.status, r.page_url,
           r.release_channel, r.created_at, u.email::text, r.workspace_id, w.name
    from public.issue_reports r
    left join auth.users u on u.id = r.user_id
    left join public.workspaces w on w.id = r.workspace_id
    where (p_status is null or p_status = '' or r.status = p_status)
    order by r.created_at desc limit 200;
end;
$$;

create or replace function public.admin_update_issue(p_id uuid, p_status text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v_old text; v_ws uuid;
begin
  if not public.is_platform_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_status not in ('new', 'seen', 'in_progress', 'fixed', 'closed') then raise exception 'Unknown status'; end if;
  select status, workspace_id into v_old, v_ws from public.issue_reports where id = p_id;
  if not found then raise exception 'Report not found'; end if;
  update public.issue_reports set status = p_status where id = p_id;
  perform public.admin_log('report.status', 'issue_report', p_id::text, v_ws, null,
                           jsonb_build_object('from', v_old, 'to', p_status));
end;
$$;

-- Accounts (platform user directory)
create or replace function public.admin_accounts(p_search text)
returns table (user_id uuid, email text, name text, created_at timestamptz, last_sign_in_at timestamptz,
               confirmed boolean, disabled boolean, workspaces bigint, is_admin boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_platform_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  return query
    select u.id, u.email::text, coalesce(u.raw_user_meta_data ->> 'full_name', u.raw_user_meta_data ->> 'name'),
           u.created_at, u.last_sign_in_at, u.email_confirmed_at is not null,
           u.banned_until is not null and u.banned_until > now(),
           (select count(*) from public.workspace_members m where m.user_id = u.id),
           exists (select 1 from public.platform_admins a where a.user_id = u.id)
    from auth.users u
    where p_search is null or p_search = '' or u.email ilike '%' || p_search || '%'
       or (u.raw_user_meta_data ->> 'full_name') ilike '%' || p_search || '%'
    order by u.created_at desc limit 300;
end;
$$;

create or replace function public.admin_system_health()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare v jsonb;
begin
  if not public.is_platform_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  select jsonb_build_object(
    'jobs', coalesce((select jsonb_agg(jsonb_build_object('status', status, 'n', n)) from (
        select status, count(*) n from public.background_jobs where created_at >= now() - interval '7 days' group by status) x), '[]'::jsonb),
    'failed_jobs', coalesce((select jsonb_agg(t order by t.created_at desc) from (
        select created_at, kind, attempts, left(coalesce(error_message, ''), 160) as error
        from public.background_jobs where status = 'failed' and created_at >= now() - interval '7 days'
        order by created_at desc limit 10) t), '[]'::jsonb),
    'connections', coalesce((select jsonb_agg(jsonb_build_object('provider', provider, 'status', status, 'n', n)) from (
        select provider, status, count(*) n from public.meeting_connections group by provider, status) x), '[]'::jsonb),
    'broken_connections', coalesce((select jsonb_agg(t order by t.updated_at desc) from (
        select provider, left(coalesce(last_error, ''), 120) as error, last_checked_at, updated_at
        from public.meeting_connections where status = 'needs_reconnect' order by updated_at desc limit 10) t), '[]'::jsonb),
    'emails', coalesce((select jsonb_agg(jsonb_build_object('kind', kind, 'n', n)) from (
        select kind, count(*) n from public.email_log where sent_at >= now() - interval '7 days' group by kind order by count(*) desc) x), '[]'::jsonb),
    'last_billing_event', (select max(received_at) from public.billing_events),
    'last_analytics_event', (select max(created_at) from public.analytics_events)
  ) into v;
  return v;
end;
$$;

do $$
declare f text;
begin
  foreach f in array array[
    'admin_audit_list(integer)', 'admin_customers(text, text)', 'admin_customer_detail(uuid)',
    'admin_set_workspace_lock(uuid, boolean, text)', 'admin_extend_trial(uuid, integer, text)',
    'admin_set_plan(uuid, text, text)', 'admin_billing_overview()', 'admin_ai_overview(integer)',
    'admin_set_workspace_ai(uuid, boolean, numeric, text)', 'admin_issue_reports(text)',
    'admin_update_issue(uuid, text)', 'admin_accounts(text)', 'admin_system_health()'
  ] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
