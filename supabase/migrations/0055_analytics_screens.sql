-- Real-screen backgrounds for the admin heatmap.
-- Only a platform admin can capture a screen (from their own signed-in view), so the picture
-- shows the admin's own workspace, never another person's research. Private bucket, admin read.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('analytics-screens', 'analytics-screens', false, 3145728, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do nothing;

create table if not exists public.analytics_screens (
  surface      text not null check (surface in ('app', 'website')),
  path         text not null,
  device       text not null,
  vw           integer not null,
  vh           integer not null,
  storage_path text not null,
  updated_at   timestamptz not null default now(),
  primary key (surface, path, device)
);

alter table public.analytics_screens enable row level security;
revoke all on public.analytics_screens from anon, authenticated;

create or replace function public.admin_page_screen(p_path text, p_surface text, p_device text)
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
  select jsonb_build_object('vw', s.vw, 'vh', s.vh, 'storage_path', s.storage_path, 'updated_at', s.updated_at)
    into v_out
    from public.analytics_screens s
   where s.path = p_path and s.surface = p_surface and s.device = p_device;
  return v_out;
end;
$$;

revoke all on function public.admin_page_screen(text, text, text) from public, anon;
grant execute on function public.admin_page_screen(text, text, text) to authenticated;
