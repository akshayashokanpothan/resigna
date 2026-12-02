-- Migration: 0025_canvas_two_way
-- Roadmap Phase 7c (FigJam → Resigna). What people do on a linked FigJam board
-- comes back to Resigna (decisions P7-5, P7-6, P7-7):
--
--   - moving an observation's sticky into another theme's section moves it
--     there (Alt-drag copies it, so it sits in both);
--   - renaming a section renames the theme;
--   - a new, named section becomes a suggested theme, and a new sticky in a
--     section becomes a suggested observation: both wait for the researcher
--     to accept or dismiss them in Resigna (origin 'import');
--   - while it waits, the person can keep editing that sticky's words.
--
-- Evidence text and consent never change from FigJam. Deleting a sticky only
-- takes it off the board. The later change wins for placement and names.
--
--   canvas_sync_log
--     Every change made from a board: who, what, when (the audit trail).
--
--   api_canvas_apply(canvas, ops)
--     Applies a batch of board changes as the caller (RLS). Each op is applied
--     or skipped on its own; the answer lists, per op, whether Resigna now
--     matches it ("applied", true also when nothing had to change) and the id
--     of anything it made. Only real changes are logged.

create table if not exists canvas_sync_log (
  id          bigint generated always as identity primary key,
  project_id  uuid not null references projects(id) on delete cascade,
  canvas_id   uuid not null,
  actor       uuid references auth.users(id) on delete set null default auth.uid(),
  action      text not null check (action in (
                'move', 'rename_theme', 'create_theme', 'create_observation', 'edit_observation'
              )),
  item_id     uuid,
  detail      jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now(),
  foreign key (canvas_id, project_id) references canvases(id, project_id) on delete cascade
);

create index if not exists canvas_sync_log_canvas_idx on canvas_sync_log (canvas_id, created_at desc);
create index if not exists canvas_sync_log_project_idx on canvas_sync_log (project_id);

alter table canvas_sync_log enable row level security;

drop policy if exists "project_member_reads_board_log" on canvas_sync_log;
create policy "project_member_reads_board_log" on canvas_sync_log for select to authenticated
  using (is_project_member(project_id));

drop policy if exists "project_member_writes_board_log" on canvas_sync_log;
create policy "project_member_writes_board_log" on canvas_sync_log for insert to authenticated
  with check (is_project_member(project_id) and actor = (select auth.uid()));

revoke all on canvas_sync_log from anon;
grant select, insert on canvas_sync_log to authenticated;

create or replace function api_canvas_apply(p_canvas_id uuid, p_ops jsonb)
returns jsonb
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  v_project uuid;
  v_study   uuid;
  v_op      jsonb;
  v_kind    text;
  v_node    text;
  v_id      uuid;
  v_theme   uuid;
  v_from    uuid;
  v_text    text;
  v_rows    integer;
  v_made    jsonb := '{}'::jsonb;   -- node id → new item id, for ops later in the batch
  v_out     jsonb := '[]'::jsonb;
  v_ok      boolean;               -- Resigna now matches the change
  v_changed boolean;               -- …and had to change for it (logged)
begin
  select c.project_id, c.study_id into v_project, v_study
  from public.canvases c where c.id = p_canvas_id;
  if v_project is null then
    raise exception 'board not found' using errcode = 'no_data_found';
  end if;
  if p_ops is null or jsonb_typeof(p_ops) <> 'array' then
    raise exception 'ops must be a list' using errcode = 'check_violation';
  end if;
  if jsonb_array_length(p_ops) > 500 then
    raise exception 'at most 500 changes at once' using errcode = 'check_violation';
  end if;

  for v_op in select e from jsonb_array_elements(p_ops) as t(e) loop
    v_kind := v_op->>'op';
    v_node := left(v_op->>'nodeId', 100);
    v_id := null;
    v_ok := false;
    v_changed := false;
    begin
      if v_kind = 'rename_theme' then
        v_text := left(btrim(v_op->>'name'), 200);
        v_id := (v_op->>'themeId')::uuid;
        if v_text <> '' and exists (
          select 1 from public.themes t
          where t.id = v_id and t.project_id = v_project and t.validation_status <> 'rejected'
        ) then
          update public.themes t set name = v_text, updated_at = now()
          where t.id = v_id and t.name is distinct from v_text;
          get diagnostics v_rows = row_count;
          v_ok := true;
          v_changed := v_rows > 0;
        end if;

      elsif v_kind = 'move' then
        v_id := (v_op->>'observationId')::uuid;
        v_theme := coalesce(nullif(v_op->>'to', '')::uuid, (v_made->>(v_op->>'toNodeId'))::uuid);
        v_from := nullif(v_op->>'from', '')::uuid;
        if v_theme is not null then
          v_changed := public.api_move_observation(
            v_project, v_id, v_theme, v_from, coalesce((v_op->>'keep')::boolean, false));
          v_ok := true;
        elsif v_from is not null and nullif(v_op->>'toNodeId', '') is null then
          -- Into "Not in a theme yet": out of the old theme.
          if not exists (select 1 from public.observations o
                         where o.id = v_id and o.project_id = v_project) then
            raise exception 'observation not found' using errcode = 'no_data_found';
          end if;
          delete from public.theme_observations tob
          where tob.theme_id = v_from and tob.observation_id = v_id and tob.project_id = v_project;
          get diagnostics v_rows = row_count;
          v_ok := true;
          v_changed := v_rows > 0;
        end if;

      elsif v_kind = 'create_theme' then
        v_text := left(btrim(v_op->>'name'), 200);
        if v_text <> '' then
          insert into public.themes (project_id, study_id, name, origin, validation_status, created_by)
          values (v_project, v_study, v_text, 'import', 'suggested', (select auth.uid()))
          returning id into v_id;
          v_ok := true;
          v_changed := true;
        end if;

      elsif v_kind = 'create_observation' then
        v_text := left(btrim(v_op->>'content'), 2000);
        v_theme := coalesce(nullif(v_op->>'themeId', '')::uuid,
                            (v_made->>(v_op->>'themeNodeId'))::uuid);
        if v_text <> '' then
          insert into public.observations
            (project_id, study_id, content, origin, validation_status, created_by)
          values (v_project, v_study, v_text, 'import', 'suggested', (select auth.uid()))
          returning id into v_id;
          -- A section whose theme is gone still gets its sticky; just no grouping.
          if v_theme is not null and exists (
            select 1 from public.themes t
            where t.id = v_theme and t.project_id = v_project and t.validation_status <> 'rejected'
          ) then
            insert into public.theme_observations
              (theme_id, observation_id, project_id, origin, validation_status, created_by)
            values (v_theme, v_id, v_project, 'import', 'suggested', (select auth.uid()));
          end if;
          v_ok := true;
          v_changed := true;
        end if;

      elsif v_kind = 'edit_observation' then
        -- Only a sticky made in FigJam that nobody has reviewed yet; the rest is Resigna's.
        v_text := left(btrim(v_op->>'content'), 2000);
        v_id := (v_op->>'observationId')::uuid;
        if v_text <> '' and exists (
          select 1 from public.observations o
          where o.id = v_id and o.project_id = v_project
            and o.origin = 'import' and o.validation_status in ('suggested', 'draft')
        ) then
          update public.observations o set content = v_text, updated_at = now()
          where o.id = v_id and o.content is distinct from v_text;
          get diagnostics v_rows = row_count;
          v_ok := true;
          v_changed := v_rows > 0;
        end if;
      end if;

      if v_ok then
        if v_node is not null and v_kind in ('create_theme', 'create_observation') then
          v_made := v_made || jsonb_build_object(v_node, v_id);
        end if;
      end if;
      if v_changed then
        insert into public.canvas_sync_log (project_id, canvas_id, action, item_id, detail)
        values (v_project, p_canvas_id, v_kind, v_id, v_op - 'op');
      end if;
    exception when others then
      -- A bad op (gone, not allowed, malformed) is skipped; the rest still apply.
      v_ok := false;
      v_changed := false;
      v_id := null;
    end;
    v_out := v_out || jsonb_build_array(jsonb_build_object(
      'nodeId', v_node, 'op', v_kind, 'applied', v_ok, 'id', v_id));
  end loop;

  return v_out;
end;
$$;

revoke all on function api_canvas_apply(uuid, jsonb) from public, anon;
grant execute on function api_canvas_apply(uuid, jsonb) to authenticated;
