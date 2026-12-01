-- Migration: 0024_canvas_sync
-- Roadmap Phase 7b (FigJam plugin, Resigna → FigJam). The plugin places a
-- project's themes as FigJam sections and its observations and quotes as
-- stickies, and Resigna remembers which sticky is which, using the canvas
-- tables from 0010 (decision P7-8: the plugin syncs themes and observations
-- directly; canvas_nodes stores the FigJam layout).
--
--   canvas_nodes.parent_theme_id
--     The theme section a card sits in. An observation in two themes is two
--     stickies, one per section, so a card is one item in one place.
--
--   One canvas per FigJam file, project and study; one card per item and
--   theme on a canvas. Deleting a theme removes its cards; the plugin places
--   its observations again on the next refresh.
--
--   api_link_canvas(project, study, tool, file key, name)
--     Finds or makes the canvas for a FigJam file. Returns its id.
--
--   api_sync_canvas_nodes(canvas, nodes)
--     Replaces the canvas's cards with what the plugin sees on the board:
--     cards it no longer sees are removed, the rest are added or moved. Each
--     changed card's sync_version goes up by one (for 7c's conflict checks).
--     Deleting a sticky in FigJam only takes it off the board: nothing else in
--     Resigna changes.
--
-- Both run as the caller (RLS), so only project members can link a board or
-- save its layout.

alter table canvas_nodes add column if not exists parent_theme_id uuid;

alter table canvas_nodes
  add constraint canvas_nodes_parent_theme_fkey
  foreign key (parent_theme_id, project_id) references themes(id, project_id)
  on delete cascade;

create index if not exists canvas_nodes_parent_theme_id_idx
  on canvas_nodes (parent_theme_id, project_id);

create unique index if not exists canvas_nodes_item_placement_idx
  on canvas_nodes (
    canvas_id,
    node_type,
    (coalesce(evidence_id, observation_id, theme_id, insight_id, opportunity_id)),
    (coalesce(parent_theme_id, '00000000-0000-0000-0000-000000000000'::uuid))
  )
  where node_type <> 'note';

create unique index if not exists canvases_external_file_idx
  on canvases (
    project_id,
    external_tool,
    external_file_key,
    (coalesce(study_id, '00000000-0000-0000-0000-000000000000'::uuid))
  )
  where external_file_key is not null;

create or replace function api_link_canvas(
  p_project_id uuid,
  p_study_id uuid,
  p_tool text,
  p_file_key text,
  p_name text
)
returns uuid
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if p_tool is null or p_tool not in ('figjam', 'figma') then
    raise exception 'tool must be figjam or figma' using errcode = 'check_violation';
  end if;
  if p_file_key is null or char_length(p_file_key) not between 1 and 200 then
    raise exception 'a file key is required' using errcode = 'check_violation';
  end if;

  select c.id into v_id
  from public.canvases c
  where c.project_id = p_project_id
    and c.external_tool = p_tool
    and c.external_file_key = p_file_key
    and c.study_id is not distinct from p_study_id;

  if v_id is null then
    insert into public.canvases
      (project_id, study_id, name, kind, external_tool, external_file_key, created_by)
    values (
      p_project_id, p_study_id, left(coalesce(nullif(btrim(p_name), ''), 'FigJam board'), 200),
      'affinity_map', p_tool, p_file_key, (select auth.uid())
    )
    returning id into v_id;
  elsif nullif(btrim(p_name), '') is not null then
    update public.canvases c set name = left(btrim(p_name), 200)
    where c.id = v_id and c.name is distinct from left(btrim(p_name), 200);
  end if;

  return v_id;
end;
$$;

revoke all on function api_link_canvas(uuid, uuid, text, text, text) from public, anon;
grant execute on function api_link_canvas(uuid, uuid, text, text, text) to authenticated;

-- The plugin's cards as rows: valid ones only, one per sticky, and one per
-- item and section (a duplicated sticky keeps the first).
create or replace function canvas_incoming_nodes(p_nodes jsonb)
returns table (
  external_node_id text, node_type text, item_id uuid, parent_theme_id uuid,
  x double precision, y double precision, width double precision, height double precision
)
language sql
immutable
set search_path = ''
as $$
  select distinct on (n.node_type, n.item_id,
                      coalesce(n.parent_theme_id, '00000000-0000-0000-0000-000000000000'::uuid))
    n.external_node_id, n.node_type, n.item_id, n.parent_theme_id, n.x, n.y, n.width, n.height
  from (
    select distinct on (e->>'externalNodeId')
      left(e->>'externalNodeId', 100) as external_node_id,
      e->>'type' as node_type,
      (e->>'itemId')::uuid as item_id,
      nullif(e->>'themeId', '')::uuid as parent_theme_id,
      coalesce((e->>'x')::double precision, 0) as x,
      coalesce((e->>'y')::double precision, 0) as y,
      nullif((e->>'width')::double precision, 0) as width,
      nullif((e->>'height')::double precision, 0) as height,
      t.ord
    from jsonb_array_elements(p_nodes) with ordinality as t(e, ord)
    where e->>'externalNodeId' is not null
      and e->>'type' in ('evidence', 'observation', 'theme')
      and e->>'itemId' is not null
    order by e->>'externalNodeId', t.ord
  ) n
  order by n.node_type, n.item_id,
    coalesce(n.parent_theme_id, '00000000-0000-0000-0000-000000000000'::uuid), n.ord;
$$;

revoke all on function canvas_incoming_nodes(jsonb) from public, anon;
grant execute on function canvas_incoming_nodes(jsonb) to authenticated;

create or replace function api_sync_canvas_nodes(p_canvas_id uuid, p_nodes jsonb)
returns integer
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  v_project uuid;
  v_count   integer;
begin
  select c.project_id into v_project from public.canvases c where c.id = p_canvas_id;
  if v_project is null then
    raise exception 'board not found' using errcode = 'no_data_found';
  end if;
  if p_nodes is null or jsonb_typeof(p_nodes) <> 'array' then
    raise exception 'nodes must be a list' using errcode = 'check_violation';
  end if;
  if jsonb_array_length(p_nodes) > 5000 then
    raise exception 'at most 5000 cards per board' using errcode = 'check_violation';
  end if;

  delete from public.canvas_nodes cn
  where cn.canvas_id = p_canvas_id
    and (cn.external_node_id is null
         or concat_ws('|', cn.external_node_id, cn.node_type,
                      coalesce(cn.evidence_id, cn.observation_id, cn.theme_id), cn.parent_theme_id)
            not in (select concat_ws('|', i.external_node_id, i.node_type, i.item_id, i.parent_theme_id)
                    from public.canvas_incoming_nodes(p_nodes) i));

  insert into public.canvas_nodes as cn
    (project_id, canvas_id, node_type, evidence_id, observation_id, theme_id, parent_theme_id,
     x, y, width, height, external_node_id, created_by)
  select v_project, p_canvas_id, i.node_type,
    case when i.node_type = 'evidence' then i.item_id end,
    case when i.node_type = 'observation' then i.item_id end,
    case when i.node_type = 'theme' then i.item_id end,
    i.parent_theme_id, i.x, i.y, i.width, i.height, i.external_node_id, (select auth.uid())
  from public.canvas_incoming_nodes(p_nodes) i
  on conflict (canvas_id, external_node_id) do update
    set x = excluded.x, y = excluded.y, width = excluded.width, height = excluded.height,
        sync_version = cn.sync_version + 1
    where (cn.x, cn.y, cn.width, cn.height)
          is distinct from (excluded.x, excluded.y, excluded.width, excluded.height);

  update public.canvases c set last_synced_at = now() where c.id = p_canvas_id;

  select count(*) into v_count from public.canvas_nodes cn where cn.canvas_id = p_canvas_id;
  return v_count;
end;
$$;

revoke all on function api_sync_canvas_nodes(uuid, jsonb) from public, anon;
grant execute on function api_sync_canvas_nodes(uuid, jsonb) to authenticated;
