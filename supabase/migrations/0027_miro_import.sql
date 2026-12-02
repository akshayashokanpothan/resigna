-- Migration: 0027_miro_import
-- Roadmap Phase 7f part 2: import a Miro board. Frames become suggested
-- themes and stickies become suggested observations (origin 'import'), which
-- wait under Themes for the researcher to accept or dismiss, as boards from
-- FigJam do (0025). One-way: Miro → Resigna.
--
--   meeting_connections.provider += 'miro'
--     A Miro sign-in is kept like a meeting account (tokens in Vault, owner
--     only, the 0026 functions). Daily import is for meetings only.
--
--   canvases.external_tool += 'miro', api_link_canvas accepts 'miro'
--     An imported board is a canvas; its canvas_nodes remember which Miro
--     item became which theme or observation, so importing again adds only
--     what is new.

alter table meeting_connections drop constraint if exists meeting_connections_provider_check;
alter table meeting_connections add constraint meeting_connections_provider_check
  check (provider in ('google', 'zoom', 'microsoft', 'miro'));

alter table meeting_connections drop constraint if exists meeting_connections_miro_no_auto_check;
alter table meeting_connections add constraint meeting_connections_miro_no_auto_check
  check (provider <> 'miro' or auto_project_id is null);

alter table canvases drop constraint if exists canvases_external_tool_check;
alter table canvases add constraint canvases_external_tool_check
  check (external_tool is null or external_tool in ('figjam', 'figma', 'miro'));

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
  if p_tool is null or p_tool not in ('figjam', 'figma', 'miro') then
    raise exception 'tool must be figjam, figma or miro' using errcode = 'check_violation';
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
      p_project_id, p_study_id,
      left(coalesce(nullif(btrim(p_name), ''),
        case when p_tool = 'miro' then 'Miro board' else 'FigJam board' end), 200),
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
