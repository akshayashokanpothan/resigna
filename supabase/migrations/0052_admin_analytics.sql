-- Migration: 0052_admin_analytics
-- Admin panel v1: first-party product analytics (production only) and the platform-admin role.
--
--   * platform_admins: the people who may open /admin. Not a workspace role. No client can read or
--     write it (RLS on, no policies); rows are added by SQL by the owner.
--   * analytics_events: page views, click positions, rage clicks, scroll depth. No text, no input
--     values, no research content: the tracker sends element tags and data-track names only.
--     Written only by the server (service role) through /api/analytics/collect.
--   * admin_* functions: aggregate reads for the admin panel. Each checks is_platform_admin().
--   * purge_old_analytics(): events are kept 180 days; the daily trash cron calls it.

create table public.platform_admins (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.platform_admins enable row level security;
revoke all on public.platform_admins from anon, authenticated;

create or replace function public.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.platform_admins a where a.user_id = (select auth.uid()));
$$;
revoke all on function public.is_platform_admin() from public, anon;
grant execute on function public.is_platform_admin() to authenticated;

create table public.analytics_events (
  id          bigint generated always as identity primary key,
  created_at  timestamptz not null default now(),
  surface     text not null check (surface in ('app', 'website')),
  anon_id     text not null,
  session_id  text not null,
  -- Set only for signed-in app events. Deleting the account deletes its events.
  user_id     uuid references auth.users (id) on delete cascade,
  kind        text not null check (kind in ('pageview', 'click', 'rage_click', 'scroll', 'event')),
  path        text not null,
  element     text,
  x_pct       smallint check (x_pct between 0 and 100),
  y_px        integer check (y_px between 0 and 100000),
  vw          integer,
  vh          integer,
  scroll_pct  smallint check (scroll_pct between 0 and 100),
  device      text check (device in ('desktop', 'tablet', 'mobile')),
  name        text,
  referrer    text,
  props       jsonb not null default '{}'::jsonb
);
create index analytics_events_time_idx on public.analytics_events (created_at desc);
create index analytics_events_surface_idx on public.analytics_events (surface, kind, created_at desc);
create index analytics_events_user_idx on public.analytics_events (user_id, created_at desc)
  where user_id is not null;
create index analytics_events_path_idx on public.analytics_events (path, kind, created_at desc);
alter table public.analytics_events enable row level security;
revoke all on public.analytics_events from anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- Admin reads
-- ---------------------------------------------------------------------------------------------

create or replace function public.admin_overview(p_surface text, p_days integer)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_from timestamptz := now() - make_interval(days => p_days);
  v_prev timestamptz := now() - make_interval(days => p_days * 2);
  v_out  jsonb;
begin
  if not public.is_platform_admin() then
    raise exception 'not allowed' using errcode = '42501';
  end if;

  select jsonb_build_object(
    'visitors',       (select count(distinct coalesce(user_id::text, anon_id)) from public.analytics_events
                        where surface = p_surface and created_at >= v_from),
    'visitors_prev',  (select count(distinct coalesce(user_id::text, anon_id)) from public.analytics_events
                        where surface = p_surface and created_at >= v_prev and created_at < v_from),
    'sessions',       (select count(distinct session_id) from public.analytics_events
                        where surface = p_surface and created_at >= v_from),
    'sessions_prev',  (select count(distinct session_id) from public.analytics_events
                        where surface = p_surface and created_at >= v_prev and created_at < v_from),
    'pageviews',      (select count(*) from public.analytics_events
                        where surface = p_surface and kind = 'pageview' and created_at >= v_from),
    'pageviews_prev', (select count(*) from public.analytics_events
                        where surface = p_surface and kind = 'pageview'
                          and created_at >= v_prev and created_at < v_from),
    'median_seconds', coalesce((
      select percentile_cont(0.5) within group (order by s.secs)
      from (select extract(epoch from max(created_at) - min(created_at)) as secs
            from public.analytics_events
            where surface = p_surface and created_at >= v_from group by session_id) s
      where s.secs > 0), 0),
    'rage_clicks',    (select count(*) from public.analytics_events
                        where surface = p_surface and kind = 'rage_click' and created_at >= v_from),
    'daily', coalesce((
      select jsonb_agg(jsonb_build_object('d', d.day, 'visitors', d.v, 'sessions', d.s) order by d.day)
      from (select (created_at at time zone 'UTC')::date as day,
                   count(distinct coalesce(user_id::text, anon_id)) as v,
                   count(distinct session_id) as s
            from public.analytics_events
            where surface = p_surface and created_at >= v_from group by 1) d), '[]'::jsonb),
    'top_pages', coalesce((
      select jsonb_agg(t order by t.views desc)
      from (select path, count(*) as views,
                   count(distinct coalesce(user_id::text, anon_id)) as visitors
            from public.analytics_events
            where surface = p_surface and kind = 'pageview' and created_at >= v_from
            group by path order by count(*) desc limit 10) t), '[]'::jsonb),
    'sources', coalesce((
      select jsonb_agg(t order by t.visitors desc)
      from (select coalesce(nullif(referrer, ''), 'Direct') as source,
                   count(distinct anon_id) as visitors
            from public.analytics_events
            where surface = p_surface and kind = 'pageview' and created_at >= v_from
            group by 1 order by 2 desc limit 8) t), '[]'::jsonb),
    'devices', coalesce((
      select jsonb_agg(t)
      from (select coalesce(device, 'desktop') as device,
                   count(distinct session_id) as sessions
            from public.analytics_events
            where surface = p_surface and created_at >= v_from group by 1) t), '[]'::jsonb),
    'recent', coalesce((
      select jsonb_agg(t)
      from (select e.created_at, e.kind, e.path, e.user_id,
                   (select coalesce(u.raw_user_meta_data ->> 'full_name', u.email)
                      from auth.users u where u.id = e.user_id) as who
            from public.analytics_events e
            where e.surface = p_surface and e.kind in ('pageview', 'rage_click')
            order by e.created_at desc limit 8) t), '[]'::jsonb)
  ) into v_out;
  return v_out;
end;
$$;

create or replace function public.admin_heatmap_paths(p_days integer)
returns table (path text, surface text, clicks bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_platform_admin() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return query
    select e.path, e.surface, count(*)
    from public.analytics_events e
    where e.kind in ('click', 'rage_click') and e.created_at >= now() - make_interval(days => p_days)
    group by e.path, e.surface order by count(*) desc limit 40;
end;
$$;

-- Click density for one page: x in 40 columns (2.5% each), y in 40 px rows.
create or replace function public.admin_heatmap(p_path text, p_days integer, p_device text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_from timestamptz := now() - make_interval(days => p_days);
  v_out jsonb;
begin
  if not public.is_platform_admin() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  select jsonb_build_object(
    'clicks',   (select count(*) from public.analytics_events
                  where path = p_path and kind in ('click', 'rage_click') and created_at >= v_from
                    and coalesce(device, 'desktop') = p_device),
    'sessions', (select count(distinct session_id) from public.analytics_events
                  where path = p_path and created_at >= v_from and coalesce(device, 'desktop') = p_device),
    'rage',     (select count(*) from public.analytics_events
                  where path = p_path and kind = 'rage_click' and created_at >= v_from
                    and coalesce(device, 'desktop') = p_device),
    'cells', coalesce((
      select jsonb_agg(jsonb_build_object('cx', c.cx, 'cy', c.cy, 'n', c.n))
      from (select least(39, (x_pct / 2.5)::int) as cx, (y_px / 40) as cy, count(*) as n
            from public.analytics_events
            where path = p_path and kind in ('click', 'rage_click') and created_at >= v_from
              and coalesce(device, 'desktop') = p_device and x_pct is not null and y_px is not null
            group by 1, 2) c), '[]'::jsonb),
    'elements', coalesce((
      select jsonb_agg(t order by t.n desc)
      from (select element, count(*) as n
            from public.analytics_events
            where path = p_path and kind in ('click', 'rage_click') and created_at >= v_from
              and coalesce(device, 'desktop') = p_device and element is not null
            group by element order by count(*) desc limit 8) t), '[]'::jsonb),
    'scroll', coalesce((
      select jsonb_agg(jsonb_build_object('depth', s.depth, 'share', s.share) order by s.depth)
      from (select b.depth,
                   round(100.0 * count(*) filter (where m.max_scroll >= b.depth) / nullif(count(*), 0)) as share
            from (select session_id, max(scroll_pct) as max_scroll from public.analytics_events
                   where path = p_path and kind = 'scroll' and created_at >= v_from
                     and coalesce(device, 'desktop') = p_device group by session_id) m
            cross join (values (25), (50), (75), (100)) as b (depth)
            group by b.depth) s), '[]'::jsonb)
  ) into v_out;
  return v_out;
end;
$$;

create or replace function public.admin_users(p_days integer, p_search text)
returns table (
  user_id uuid, name text, email text, first_seen timestamptz, last_seen timestamptz,
  sessions bigint, pageviews bigint, rage_clicks bigint, active_seconds bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_platform_admin() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return query
    select e.user_id,
           coalesce(u.raw_user_meta_data ->> 'full_name', u.raw_user_meta_data ->> 'name'),
           u.email::text,
           min(e.created_at), max(e.created_at),
           count(distinct e.session_id),
           count(*) filter (where e.kind = 'pageview'),
           count(*) filter (where e.kind = 'rage_click'),
           coalesce((select sum(x.secs)::bigint from (
              select extract(epoch from max(e2.created_at) - min(e2.created_at)) as secs
              from public.analytics_events e2
              where e2.user_id = e.user_id and e2.created_at >= now() - make_interval(days => p_days)
              group by e2.session_id) x), 0)
    from public.analytics_events e
    join auth.users u on u.id = e.user_id
    where e.user_id is not null and e.created_at >= now() - make_interval(days => p_days)
      and (p_search is null or p_search = ''
           or u.email ilike '%' || p_search || '%'
           or (u.raw_user_meta_data ->> 'full_name') ilike '%' || p_search || '%')
    group by e.user_id, u.raw_user_meta_data, u.email
    order by max(e.created_at) desc
    limit 200;
end;
$$;

create or replace function public.admin_user_timeline(p_user uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare v_out jsonb;
begin
  if not public.is_platform_admin() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  select jsonb_build_object(
    'user', (select jsonb_build_object('id', u.id, 'email', u.email,
                'name', coalesce(u.raw_user_meta_data ->> 'full_name', u.raw_user_meta_data ->> 'name'),
                'joined', u.created_at)
             from auth.users u where u.id = p_user),
    'sessions', coalesce((
      select jsonb_agg(s order by s.started desc)
      from (select session_id, min(created_at) as started,
                   extract(epoch from max(created_at) - min(created_at))::int as seconds,
                   count(*) filter (where kind = 'pageview') as pageviews,
                   count(*) filter (where kind = 'rage_click') as rage,
                   min(device) as device
            from public.analytics_events where user_id = p_user
            group by session_id order by min(created_at) desc limit 20) s), '[]'::jsonb),
    'events', coalesce((
      select jsonb_agg(t order by t.created_at desc)
      from (select created_at, session_id, kind, path, element, x_pct, y_px, scroll_pct, name
            from public.analytics_events where user_id = p_user and kind <> 'scroll'
            order by created_at desc limit 1500) t), '[]'::jsonb)
  ) into v_out;
  return v_out;
end;
$$;

-- Activation funnel from page views: a person is counted at a step once they have reached it.
create or replace function public.admin_funnel(p_days integer)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_from timestamptz := now() - make_interval(days => p_days);
  v_out jsonb;
begin
  if not public.is_platform_admin() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  with who as (
    select coalesce(user_id::text, anon_id) as k, path
    from public.analytics_events
    where surface = 'app' and kind = 'pageview' and created_at >= v_from
  ), steps as (
    select 1 as n, 'Opened the app' as label, count(distinct k) as c from who
    union all select 2, 'Opened a project', count(distinct k) from who where path like '/projects/[id]%'
    union all select 3, 'Opened a source', count(distinct k) from who where path like '/projects/[id]/sources/[id]%'
    union all select 4, 'Reached themes or insights', count(distinct k) from who
      where path in ('/projects/[id]?tab=themes', '/projects/[id]?tab=insights')
    union all select 5, 'Opened a findings page or artifact', count(distinct k) from who
      where path like '/projects/[id]/findings/[id]%' or path like '/projects/[id]/artifacts/[id]%'
  )
  select jsonb_build_object(
    'steps', (select jsonb_agg(jsonb_build_object('label', label, 'count', c) order by n) from steps),
    'pages', coalesce((
      select jsonb_agg(t order by t.views desc)
      from (select path, count(*) filter (where kind = 'pageview') as views,
                   count(distinct coalesce(user_id::text, anon_id)) as visitors,
                   count(*) filter (where kind = 'rage_click') as rage
            from public.analytics_events
            where surface = 'app' and created_at >= v_from
            group by path having count(*) filter (where kind = 'pageview') > 0
            order by 2 desc limit 15) t), '[]'::jsonb)
  ) into v_out;
  return v_out;
end;
$$;

revoke all on function public.admin_overview(text, integer) from public, anon;
revoke all on function public.admin_heatmap_paths(integer) from public, anon;
revoke all on function public.admin_heatmap(text, integer, text) from public, anon;
revoke all on function public.admin_users(integer, text) from public, anon;
revoke all on function public.admin_user_timeline(uuid) from public, anon;
revoke all on function public.admin_funnel(integer) from public, anon;
grant execute on function public.admin_overview(text, integer) to authenticated;
grant execute on function public.admin_heatmap_paths(integer) to authenticated;
grant execute on function public.admin_heatmap(text, integer, text) to authenticated;
grant execute on function public.admin_users(integer, text) to authenticated;
grant execute on function public.admin_user_timeline(uuid) to authenticated;
grant execute on function public.admin_funnel(integer) to authenticated;

-- Retention: 180 days. Called by the daily trash cron with the service role.
create or replace function public.purge_old_analytics()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare v_n integer;
begin
  delete from public.analytics_events where created_at < now() - interval '180 days';
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;
revoke all on function public.purge_old_analytics() from public, anon, authenticated;
