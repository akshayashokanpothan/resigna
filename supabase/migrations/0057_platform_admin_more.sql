-- Platform admin, part 2: admin roles, announcements and maintenance banner, feature flags,
-- per-engine AI switches, compliance requests and consent overview, alerts.
-- Same rules as 0056: security definer, re-check the admin, every change needs a reason and is audited.

-- Roles. owner = everything; support = customers, reports, announcements, requests; analyst = read only.
alter table public.platform_admins add column if not exists role text not null default 'owner';
alter table public.platform_admins drop constraint if exists platform_admins_role_check;
alter table public.platform_admins add constraint platform_admins_role_check
  check (role in ('owner', 'support', 'analyst'));

create or replace function public.admin_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select a.role from public.platform_admins a where a.user_id = (select auth.uid());
$$;
revoke all on function public.admin_role() from public, anon;
grant execute on function public.admin_role() to authenticated;

create or replace function public.admin_has_role(p_roles text[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select a.role = any (p_roles) from public.platform_admins a where a.user_id = (select auth.uid())), false);
$$;
revoke all on function public.admin_has_role(text[]) from public, anon;
grant execute on function public.admin_has_role(text[]) to authenticated;

-- Tighten the existing changing functions from 0056: swap their admin check for a role check.
do $$
declare
  r record;
  def text;
begin
  for r in select * from (values
    ('admin_set_workspace_lock(uuid, boolean, text)', array['owner', 'support']),
    ('admin_extend_trial(uuid, integer, text)', array['owner', 'support']),
    ('admin_update_issue(uuid, text)', array['owner', 'support']),
    ('admin_note_action(text, text, text, uuid, text, jsonb)', array['owner', 'support']),
    ('admin_set_plan(uuid, text, text)', array['owner']),
    ('admin_set_workspace_ai(uuid, boolean, numeric, text)', array['owner'])
  ) as v (sig, roles) loop
    def := pg_get_functiondef(('public.' || r.sig)::regprocedure);
    def := replace(def, 'if not public.is_platform_admin() then',
                   format('if not public.admin_has_role(%L::text[]) then', r.roles));
    execute def;
  end loop;
end $$;

-- Admin team (owner only).
create or replace function public.admin_team()
returns table (user_id uuid, email text, role text, created_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_platform_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  return query
    select a.user_id, u.email::text, a.role, a.created_at
    from public.platform_admins a join auth.users u on u.id = a.user_id
    order by a.created_at;
end;
$$;

create or replace function public.admin_set_admin(p_email text, p_role text, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v_user uuid; v_old text;
begin
  if not public.admin_has_role(array['owner']) then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_reason is null or char_length(btrim(p_reason)) < 3 then raise exception 'A reason is required'; end if;
  if p_role not in ('owner', 'support', 'analyst') then raise exception 'Unknown role'; end if;
  select u.id into v_user from auth.users u where lower(u.email::text) = lower(btrim(p_email));
  if v_user is null then raise exception 'No account with that email. They need to sign up first.'; end if;
  select role into v_old from public.platform_admins where user_id = v_user;
  if v_old = 'owner' and p_role <> 'owner'
     and (select count(*) from public.platform_admins where role = 'owner') <= 1 then
    raise exception 'There must be at least one owner';
  end if;
  insert into public.platform_admins (user_id, role) values (v_user, p_role)
  on conflict (user_id) do update set role = excluded.role;
  perform public.admin_log('team.set', 'admin', v_user::text, null, btrim(p_reason),
                           jsonb_build_object('email', lower(btrim(p_email)), 'role', p_role, 'was', v_old));
end;
$$;

create or replace function public.admin_remove_admin(p_user uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v_role text;
begin
  if not public.admin_has_role(array['owner']) then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_reason is null or char_length(btrim(p_reason)) < 3 then raise exception 'A reason is required'; end if;
  if p_user = (select auth.uid()) then raise exception 'You cannot remove yourself'; end if;
  select role into v_role from public.platform_admins where user_id = p_user;
  if v_role is null then raise exception 'Not an admin'; end if;
  if v_role = 'owner' and (select count(*) from public.platform_admins where role = 'owner') <= 1 then
    raise exception 'There must be at least one owner';
  end if;
  delete from public.platform_admins where user_id = p_user;
  perform public.admin_log('team.remove', 'admin', p_user::text, null, btrim(p_reason), jsonb_build_object('role', v_role));
end;
$$;

-- Announcements and the maintenance banner. Signed-in people read the live ones.
create table if not exists public.platform_announcements (
  id         uuid primary key default gen_random_uuid(),
  kind       text not null check (kind in ('info', 'maintenance', 'release')),
  title      text not null check (char_length(title) between 1 and 120),
  body       text not null default '' check (char_length(body) <= 600),
  starts_at  timestamptz not null default now(),
  ends_at    timestamptz,
  active     boolean not null default true,
  created_at timestamptz not null default now(),
  created_by uuid
);
alter table public.platform_announcements enable row level security;
revoke all on public.platform_announcements from anon, authenticated;
grant select on public.platform_announcements to authenticated;
drop policy if exists platform_announcements_live_read on public.platform_announcements;
create policy platform_announcements_live_read on public.platform_announcements
  for select to authenticated
  using (active and starts_at <= now() and (ends_at is null or ends_at > now()));

create or replace function public.admin_announcements()
returns setof public.platform_announcements
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_platform_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  return query select * from public.platform_announcements order by created_at desc limit 100;
end;
$$;

create or replace function public.admin_save_announcement(
  p_id uuid, p_kind text, p_title text, p_body text, p_starts timestamptz, p_ends timestamptz,
  p_active boolean, p_reason text
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare v_id uuid;
begin
  if not public.admin_has_role(array['owner', 'support']) then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_reason is null or char_length(btrim(p_reason)) < 3 then raise exception 'A reason is required'; end if;
  if p_ends is not null and p_ends <= coalesce(p_starts, now()) then raise exception 'The end must be after the start'; end if;
  if p_id is null then
    insert into public.platform_announcements (kind, title, body, starts_at, ends_at, active, created_by)
    values (p_kind, btrim(p_title), btrim(coalesce(p_body, '')), coalesce(p_starts, now()), p_ends, coalesce(p_active, true), (select auth.uid()))
    returning id into v_id;
  else
    update public.platform_announcements
       set kind = p_kind, title = btrim(p_title), body = btrim(coalesce(p_body, '')),
           starts_at = coalesce(p_starts, starts_at), ends_at = p_ends, active = coalesce(p_active, active)
     where id = p_id returning id into v_id;
    if v_id is null then raise exception 'Announcement not found'; end if;
  end if;
  perform public.admin_log(case when p_id is null then 'announcement.create' else 'announcement.update' end,
                           'announcement', v_id::text, null, btrim(p_reason),
                           jsonb_build_object('kind', p_kind, 'title', btrim(p_title), 'active', coalesce(p_active, true)));
  return v_id;
end;
$$;

-- Feature flags. The app reads them with its own session; only owners change them.
create table if not exists public.platform_feature_flags (
  key         text primary key check (key ~ '^[a-z0-9][a-z0-9_.-]{1,59}$'),
  description text not null default '',
  enabled     boolean not null default false,
  updated_at  timestamptz not null default now(),
  updated_by  uuid
);
alter table public.platform_feature_flags enable row level security;
revoke all on public.platform_feature_flags from anon, authenticated;
grant select on public.platform_feature_flags to authenticated;
drop policy if exists platform_feature_flags_read on public.platform_feature_flags;
create policy platform_feature_flags_read on public.platform_feature_flags for select to authenticated using (true);

create or replace function public.admin_save_feature_flag(p_key text, p_description text, p_enabled boolean, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.admin_has_role(array['owner']) then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_reason is null or char_length(btrim(p_reason)) < 3 then raise exception 'A reason is required'; end if;
  if p_key !~ '^[a-z0-9][a-z0-9_.-]{1,59}$' then raise exception 'Use a key like new-export (letters, numbers, dots, dashes)'; end if;
  insert into public.platform_feature_flags (key, description, enabled, updated_by)
  values (p_key, btrim(coalesce(p_description, '')), p_enabled, (select auth.uid()))
  on conflict (key) do update
    set description = case when btrim(coalesce(p_description, '')) = '' then public.platform_feature_flags.description else btrim(p_description) end,
        enabled = excluded.enabled, updated_at = now(), updated_by = excluded.updated_by;
  perform public.admin_log('flag.set', 'feature_flag', p_key, null, btrim(p_reason), jsonb_build_object('enabled', p_enabled));
end;
$$;

-- Per-engine AI switches: Motif (everyday paid engine) and Chorus (deep engine). Off = not used.
create table if not exists public.platform_engine_switches (
  engine     text primary key check (engine in ('motif', 'chorus')),
  enabled    boolean not null default true,
  reason     text,
  updated_at timestamptz not null default now(),
  updated_by uuid
);
insert into public.platform_engine_switches (engine) values ('motif'), ('chorus') on conflict do nothing;
alter table public.platform_engine_switches enable row level security;
revoke all on public.platform_engine_switches from anon, authenticated;
grant select on public.platform_engine_switches to authenticated;
drop policy if exists platform_engine_switches_read on public.platform_engine_switches;
create policy platform_engine_switches_read on public.platform_engine_switches for select to authenticated using (true);

create or replace function public.admin_set_engine_switch(p_engine text, p_enabled boolean, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.admin_has_role(array['owner']) then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_reason is null or char_length(btrim(p_reason)) < 3 then raise exception 'A reason is required'; end if;
  update public.platform_engine_switches
     set enabled = p_enabled, reason = btrim(p_reason), updated_at = now(), updated_by = (select auth.uid())
   where engine = p_engine;
  if not found then raise exception 'Unknown engine'; end if;
  perform public.admin_log('engine.switch', 'engine', p_engine, null, btrim(p_reason), jsonb_build_object('enabled', p_enabled));
end;
$$;

-- Compliance: access, deletion and correction requests received (usually by email), with a due date.
create table if not exists public.data_requests (
  id              uuid primary key default gen_random_uuid(),
  created_at      timestamptz not null default now(),
  kind            text not null check (kind in ('export', 'delete', 'correction', 'other')),
  requester_email text not null check (char_length(requester_email) between 3 and 200),
  workspace_id    uuid references public.workspaces (id) on delete set null,
  status          text not null default 'received' check (status in ('received', 'in_progress', 'done', 'rejected')),
  due_at          timestamptz not null default now() + interval '30 days',
  note            text not null default '',
  completed_at    timestamptz,
  created_by      uuid,
  handled_by      uuid
);
create index if not exists data_requests_status_idx on public.data_requests (status, due_at);
alter table public.data_requests enable row level security;
revoke all on public.data_requests from anon, authenticated;

create or replace function public.admin_data_requests()
returns table (id uuid, created_at timestamptz, kind text, requester_email text, workspace_id uuid,
               workspace_name text, status text, due_at timestamptz, note text, completed_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_platform_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  return query
    select d.id, d.created_at, d.kind, d.requester_email, d.workspace_id, w.name, d.status, d.due_at, d.note, d.completed_at
    from public.data_requests d left join public.workspaces w on w.id = d.workspace_id
    order by (d.status in ('done', 'rejected')), d.due_at limit 200;
end;
$$;

create or replace function public.admin_create_data_request(p_kind text, p_email text, p_workspace uuid, p_note text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare v_id uuid;
begin
  if not public.admin_has_role(array['owner', 'support']) then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_kind not in ('export', 'delete', 'correction', 'other') then raise exception 'Unknown request type'; end if;
  if p_email is null or p_email !~ '^[^@\s]+@[^@\s]+$' then raise exception 'Enter the requester''s email'; end if;
  insert into public.data_requests (kind, requester_email, workspace_id, note, created_by)
  values (p_kind, lower(btrim(p_email)), p_workspace, btrim(coalesce(p_note, '')), (select auth.uid()))
  returning id into v_id;
  perform public.admin_log('request.create', 'data_request', v_id::text, p_workspace, 'Request received',
                           jsonb_build_object('kind', p_kind));
  return v_id;
end;
$$;

create or replace function public.admin_update_data_request(p_id uuid, p_status text, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v_ws uuid;
begin
  if not public.admin_has_role(array['owner', 'support']) then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_status not in ('received', 'in_progress', 'done', 'rejected') then raise exception 'Unknown status'; end if;
  if p_status in ('done', 'rejected') and char_length(btrim(coalesce(p_note, ''))) < 3 then
    raise exception 'Say what was done (or why it was refused) before closing';
  end if;
  update public.data_requests
     set status = p_status,
         note = case when btrim(coalesce(p_note, '')) = '' then note else btrim(p_note) end,
         completed_at = case when p_status in ('done', 'rejected') then now() else null end,
         handled_by = (select auth.uid())
   where id = p_id returning workspace_id into v_ws;
  if not found then raise exception 'Request not found'; end if;
  perform public.admin_log('request.update', 'data_request', p_id::text, v_ws,
                           nullif(btrim(coalesce(p_note, '')), ''), jsonb_build_object('status', p_status));
end;
$$;

-- Consent overview: counts only, never participant names or notes.
create or replace function public.admin_consent_overview()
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
    'totals', coalesce((select jsonb_object_agg(consent_status, n) from (
        select consent_status, count(*) n from public.participants group by consent_status) x), '{}'::jsonb),
    'workspaces', coalesce((select jsonb_agg(t order by t.participants desc) from (
        select w.id as workspace_id, w.name, count(pt.id) as participants,
               count(*) filter (where pt.consent_status = 'pending') as pending,
               count(*) filter (where pt.consent_status = 'withdrawn') as withdrawn,
               count(*) filter (where pt.consent_status = 'limited') as limited
        from public.participants pt
        join public.projects p on p.id = pt.project_id
        join public.workspaces w on w.id = p.workspace_id
        group by w.id, w.name order by count(pt.id) desc limit 30) t), '[]'::jsonb)
  ) into v;
  return v;
end;
$$;

-- Alerts: what needs attention right now. Computed on demand; the daily digest uses the same list.
create or replace function public.admin_alerts_core()
returns table (severity text, kind text, title text, detail text, workspace_id uuid, workspace_name text, at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  return query
  with a as (
    select 'high'::text sev, 'past_due'::text k, 'Payment overdue'::text t,
           'Subscription is past due'::text d, p.workspace_id wid, p.updated_at ts
    from public.workspace_plans p where p.status = 'past_due'
    union all
    select 'medium', 'payment_failed', 'Payment failed', e.event_type, e.workspace_id, e.received_at
    from public.billing_events e
    where e.event_type = 'payment.failed' and e.received_at >= now() - interval '7 days'
    union all
    select 'medium', 'trial_ending', 'Trial ends within 3 days',
           'Ends ' || to_char(p.trial_ends_at, 'DD Mon'), p.workspace_id, p.trial_ends_at
    from public.workspace_plans p
    where p.status = 'trialing' and p.trial_ends_at between now() and now() + interval '3 days'
    union all
    select 'high', 'ai_failures', 'AI runs are failing',
           count(*) filter (where r.status = 'failed') || ' of ' || count(*) || ' runs failed in the last 24 hours',
           null::uuid, max(r.created_at)
    from public.ai_runs r where r.created_at >= now() - interval '24 hours'
    having count(*) >= 10 and count(*) filter (where r.status = 'failed') * 5 >= count(*)
    union all
    select 'medium', 'ai_cap', 'Near the monthly AI cap',
           round(spent.cost, 2) || ' of ' || s.monthly_cap_usd || ' USD used this month', s.workspace_id, now()
    from public.workspace_ai_settings s
    join lateral (select coalesce(sum(r.cost_usd), 0) cost from public.ai_runs r
                  where r.workspace_id = s.workspace_id and r.created_at >= date_trunc('month', now())) spent on true
    where s.ai_enabled and s.monthly_cap_usd > 0 and spent.cost >= s.monthly_cap_usd * 0.8
    union all
    select 'medium', 'jobs_failed', 'Background jobs failing',
           count(*) || ' failed in the last 24 hours', null::uuid, max(j.created_at)
    from public.background_jobs j where j.status = 'failed' and j.created_at >= now() - interval '24 hours'
    having count(*) >= 3
    union all
    select 'medium', 'connection', 'Meeting connection needs reconnecting', m.provider, null::uuid, m.updated_at
    from public.meeting_connections m where m.status = 'needs_reconnect'
    union all
    select 'medium', 'support_waiting', 'Report waiting over 24 hours',
           '#' || r.ref_number || ' ' || left(r.title, 80), r.workspace_id, r.created_at
    from public.issue_reports r where r.status = 'new' and r.created_at < now() - interval '24 hours'
    union all
    select case when d.due_at < now() then 'high' else 'medium' end, 'data_request',
           case when d.due_at < now() then 'Data request overdue' else 'Data request due soon' end,
           d.kind || ' request from ' || d.requester_email || ', due ' || to_char(d.due_at, 'DD Mon'),
           d.workspace_id, d.due_at
    from public.data_requests d
    where d.status in ('received', 'in_progress') and d.due_at < now() + interval '7 days'
  )
  select a.sev, a.k, a.t, a.d, a.wid, w.name, a.ts
  from a left join public.workspaces w on w.id = a.wid
  order by (a.sev = 'high') desc, a.ts desc nulls last;
end;
$$;

revoke all on function public.admin_alerts_core() from public, anon, authenticated;

create or replace function public.admin_alerts()
returns table (severity text, kind text, title text, detail text, workspace_id uuid, workspace_name text, at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_platform_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  return query select * from public.admin_alerts_core();
end;
$$;

-- Admin emails for the daily digest (server only, service role).
create or replace function public.admin_digest_recipients()
returns table (email text)
language sql
stable
security definer
set search_path = ''
as $$
  select u.email::text from public.platform_admins a join auth.users u on u.id = a.user_id
  where a.role in ('owner', 'support') and u.email is not null;
$$;
revoke all on function public.admin_digest_recipients() from public, anon, authenticated;
grant execute on function public.admin_digest_recipients() to service_role;

-- The digest reads the alert list without a signed-in admin (service role).
create or replace function public.admin_alerts_for_digest()
returns table (severity text, kind text, title text, detail text, workspace_name text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if (select auth.role()) <> 'service_role' then raise exception 'not allowed' using errcode = '42501'; end if;
  return query select x.severity, x.kind, x.title, x.detail, x.workspace_name from public.admin_alerts_core() x;
end;
$$;
revoke all on function public.admin_alerts_for_digest() from public, anon, authenticated;
grant execute on function public.admin_alerts_for_digest() to service_role;

do $$
declare f text;
begin
  foreach f in array array[
    'admin_team()', 'admin_set_admin(text, text, text)', 'admin_remove_admin(uuid, text)',
    'admin_announcements()', 'admin_save_announcement(uuid, text, text, text, timestamptz, timestamptz, boolean, text)',
    'admin_save_feature_flag(text, text, boolean, text)', 'admin_set_engine_switch(text, boolean, text)',
    'admin_data_requests()', 'admin_create_data_request(text, text, uuid, text)',
    'admin_update_data_request(uuid, text, text)', 'admin_consent_overview()', 'admin_alerts()'
  ] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
