-- Admin analytics, page-wise view: a list of pages and a detail per page.
-- Same rules as 0052: security definer, admin check inside, no access for anon.

create or replace function public.admin_pages(p_surface text, p_days integer)
returns table (
  path text,
  views bigint,
  visitors bigint,
  clicks bigint,
  rage bigint,
  avg_scroll integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_from timestamptz := now() - make_interval(days => p_days);
begin
  if not public.is_platform_admin() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return query
  select e.path,
         count(*) filter (where e.kind = 'pageview'),
         count(distinct coalesce(e.user_id::text, e.anon_id)),
         count(*) filter (where e.kind in ('click', 'rage_click')),
         count(*) filter (where e.kind = 'rage_click'),
         coalesce(round(avg(e.scroll_pct) filter (where e.kind = 'scroll'))::integer, 0)
  from public.analytics_events e
  where e.surface = p_surface and e.created_at >= v_from
  group by e.path
  having count(*) filter (where e.kind = 'pageview') > 0
  order by 2 desc
  limit 200;
end;
$$;

create or replace function public.admin_page_detail(p_path text, p_surface text, p_days integer)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_from timestamptz := now() - make_interval(days => p_days);
  v_prev timestamptz := now() - make_interval(days => p_days * 2);
  v_out jsonb;
begin
  if not public.is_platform_admin() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  select jsonb_build_object(
    'views',      (select count(*) from public.analytics_events
                    where path = p_path and surface = p_surface and kind = 'pageview' and created_at >= v_from),
    'views_prev', (select count(*) from public.analytics_events
                    where path = p_path and surface = p_surface and kind = 'pageview'
                      and created_at >= v_prev and created_at < v_from),
    'visitors',   (select count(distinct coalesce(user_id::text, anon_id)) from public.analytics_events
                    where path = p_path and surface = p_surface and created_at >= v_from),
    'clicks',     (select count(*) from public.analytics_events
                    where path = p_path and surface = p_surface and kind in ('click', 'rage_click') and created_at >= v_from),
    'rage',       (select count(*) from public.analytics_events
                    where path = p_path and surface = p_surface and kind = 'rage_click' and created_at >= v_from),
    'daily', coalesce((
      select jsonb_agg(jsonb_build_object('d', g.d, 'views', coalesce(v.n, 0)) order by g.d)
      from generate_series(current_date - (p_days - 1), current_date, interval '1 day') as g (d)
      left join (select created_at::date as d, count(*) as n from public.analytics_events
                  where path = p_path and surface = p_surface and kind = 'pageview' and created_at >= v_from
                  group by 1) v on v.d = g.d::date), '[]'::jsonb),
    'referrers', coalesce((
      select jsonb_agg(t order by t.n desc)
      from (select coalesce(nullif(referrer, ''), 'Direct') as source, count(*) as n
            from public.analytics_events
            where path = p_path and surface = p_surface and kind = 'pageview' and created_at >= v_from
            group by 1 order by 2 desc limit 6) t), '[]'::jsonb),
    'people', coalesce((
      select jsonb_agg(t order by t.views desc)
      from (select e.user_id, coalesce(u.raw_user_meta_data ->> 'full_name', u.raw_user_meta_data ->> 'name', u.email::text, 'Anonymous visitor') as who,
                   count(*) filter (where e.kind = 'pageview') as views,
                   count(*) filter (where e.kind in ('click', 'rage_click')) as clicks,
                   max(e.created_at) as last_seen
            from public.analytics_events e
            left join auth.users u on u.id = e.user_id
            where e.path = p_path and e.surface = p_surface and e.created_at >= v_from
            group by e.user_id, u.raw_user_meta_data, u.email
            order by 3 desc limit 10) t), '[]'::jsonb)
  ) into v_out;
  return v_out;
end;
$$;

revoke all on function public.admin_pages(text, integer) from public, anon;
revoke all on function public.admin_page_detail(text, text, integer) from public, anon;
grant execute on function public.admin_pages(text, integer) to authenticated;
grant execute on function public.admin_page_detail(text, text, integer) to authenticated;

-- Heatmap for one page, optionally for one person (p_user null = everyone).
create or replace function public.admin_page_heatmap(
  p_path text, p_surface text, p_days integer, p_device text, p_user uuid
)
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
  with ev as (
    select * from public.analytics_events
    where path = p_path and surface = p_surface and created_at >= v_from
      and coalesce(device, 'desktop') = p_device
      and (p_user is null or user_id = p_user)
  )
  select jsonb_build_object(
    'clicks',   (select count(*) from ev where kind in ('click', 'rage_click')),
    'sessions', (select count(distinct session_id) from ev),
    'rage',     (select count(*) from ev where kind = 'rage_click'),
    'cells', coalesce((
      select jsonb_agg(jsonb_build_object('cx', c.cx, 'cy', c.cy, 'n', c.n))
      from (select least(39, (x_pct / 2.5)::int) as cx, (y_px / 40) as cy, count(*) as n
            from ev where kind in ('click', 'rage_click') and x_pct is not null and y_px is not null
            group by 1, 2) c), '[]'::jsonb),
    'elements', coalesce((
      select jsonb_agg(t order by t.n desc)
      from (select element, count(*) as n from ev
            where kind in ('click', 'rage_click') and element is not null
            group by element order by count(*) desc limit 8) t), '[]'::jsonb),
    'scroll', coalesce((
      select jsonb_agg(jsonb_build_object('depth', s.depth, 'share', s.share) order by s.depth)
      from (select b.depth,
                   round(100.0 * count(*) filter (where m.max_scroll >= b.depth) / nullif(count(*), 0)) as share
            from (select session_id, max(scroll_pct) as max_scroll from ev where kind = 'scroll' group by session_id) m
            cross join (values (25), (50), (75), (100)) as b (depth)
            group by b.depth) s), '[]'::jsonb)
  ) into v_out;
  return v_out;
end;
$$;

revoke all on function public.admin_page_heatmap(text, text, integer, text, uuid) from public, anon;
grant execute on function public.admin_page_heatmap(text, text, integer, text, uuid) to authenticated;
