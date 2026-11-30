-- Migration: 0018_workspace_overview
-- The Overview page (roadmap Phase 5c): one row per active project in a
-- workspace with what's there and what's waiting, so the page can show
-- totals, research signals and suggested next steps without a query per
-- project. Security invoker: row-level security limits it to what the caller
-- can see. Counts only; the page links down to the work itself.

create or replace function workspace_overview(p_workspace_id uuid)
returns table (
  project_id            uuid,
  project_name          text,
  updated_at            timestamptz,
  studies               integer,
  sources               integer,
  -- Sources with text but no accepted quote yet.
  sources_without_quotes integer,
  quotes                integer,
  participants          integer,
  observations          integer,
  -- Accepted observations in no accepted theme.
  unsorted_observations integer,
  themes                integer,
  -- Accepted themes no insight draws on yet.
  themes_without_insights integer,
  insights              integer,
  draft_insights        integer,
  open_patterns         integer,
  open_gaps             integer,
  open_contradictions   integer
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    p.id,
    p.name,
    p.updated_at,
    (select count(*) from public.studies s where s.project_id = p.id)::int,
    (select count(*) from public.research_sources rs where rs.project_id = p.id)::int,
    (select count(*) from public.research_sources rs
      where rs.project_id = p.id
        and rs.content_text is not null
        and not exists (
          select 1 from public.evidence e
          where e.source_id = rs.id and e.validation_status = 'accepted'
        ))::int,
    (select count(*) from public.evidence e
      where e.project_id = p.id and e.validation_status = 'accepted')::int,
    (select count(*) from public.participants pa where pa.project_id = p.id)::int,
    (select count(*) from public.observations o
      where o.project_id = p.id and o.validation_status = 'accepted')::int,
    (select count(*) from public.observations o
      where o.project_id = p.id and o.validation_status = 'accepted'
        and not exists (
          select 1 from public.theme_observations tob
          join public.themes t on t.id = tob.theme_id
          where tob.observation_id = o.id
            and tob.validation_status = 'accepted'
            and t.validation_status = 'accepted'
        ))::int,
    (select count(*) from public.themes t
      where t.project_id = p.id and t.validation_status = 'accepted')::int,
    (select count(*) from public.themes t
      where t.project_id = p.id and t.validation_status = 'accepted'
        and not exists (
          select 1 from public.insight_themes it
          join public.insights i on i.id = it.insight_id
          where it.theme_id = t.id and i.validation_status <> 'rejected'
        ))::int,
    (select count(*) from public.insights i
      where i.project_id = p.id and i.validation_status = 'accepted')::int,
    (select count(*) from public.insights i
      where i.project_id = p.id and i.validation_status in ('suggested', 'draft'))::int,
    (select count(*) from public.research_signals rsg
      where rsg.project_id = p.id and rsg.status = 'open' and rsg.kind = 'pattern')::int,
    (select count(*) from public.research_signals rsg
      where rsg.project_id = p.id and rsg.status = 'open' and rsg.kind = 'gap')::int,
    (select count(*) from public.research_signals rsg
      where rsg.project_id = p.id and rsg.status = 'open' and rsg.kind = 'contradiction')::int
  from public.projects p
  where p.workspace_id = p_workspace_id
    and p.status = 'active'
  order by p.updated_at desc;
$$;

revoke all on function workspace_overview(uuid) from public, anon;
grant execute on function workspace_overview(uuid) to authenticated;
