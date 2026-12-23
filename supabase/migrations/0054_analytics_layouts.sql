-- Page layout skeletons for the admin heatmap background.
-- One row per page and device: only box positions and kinds, never text or values.
-- Written by /api/analytics/collect with the service role; read by admins only.

create table if not exists public.analytics_layouts (
  surface    text not null check (surface in ('app', 'website')),
  path       text not null,
  device     text not null,
  vw         integer not null,
  vh         integer not null,
  boxes      jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (surface, path, device)
);

alter table public.analytics_layouts enable row level security;
revoke all on public.analytics_layouts from anon, authenticated;

create or replace function public.admin_page_layout(p_path text, p_surface text, p_device text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_out jsonb;
begin
  if not public.is_platform_admin() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  select jsonb_build_object('vw', l.vw, 'vh', l.vh, 'boxes', l.boxes, 'updated_at', l.updated_at)
    into v_out
    from public.analytics_layouts l
   where l.path = p_path and l.surface = p_surface and l.device = p_device;
  return v_out;
end;
$$;

revoke all on function public.admin_page_layout(text, text, text) from public, anon;
grant execute on function public.admin_page_layout(text, text, text) to authenticated;
