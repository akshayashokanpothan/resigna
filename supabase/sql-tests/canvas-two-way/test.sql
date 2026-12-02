-- Phase 7c test: changes made on a FigJam board come back to Resigna (migration 0025).
-- Every check prints ok; any failed check raises and stops the run.
\set ON_ERROR_STOP 1
insert into auth.users (id, email) values
  ('aaaaaaaa-0000-0000-0000-000000000001','owner@example.com'),
  ('bbbbbbbb-0000-0000-0000-000000000002','outsider@example.com');
select set_config('request.jwt.claim.sub','aaaaaaaa-0000-0000-0000-000000000001',false);
set role authenticated;
\set P1 '''11111111-0000-0000-0000-000000000001'''
insert into projects (id, workspace_id, name) select :P1, w.id, 'Booking' from workspaces w where owner_id = auth.uid();
insert into themes (id, project_id, name) values
  ('7e000000-0000-0000-0000-000000000001', :P1, 'Rebooking'),
  ('7e000000-0000-0000-0000-000000000002', :P1, 'Trust');
insert into observations (id, project_id, content) values
  ('0b000000-0000-0000-0000-000000000001', :P1, 'People rebook on the phone'),
  ('0b000000-0000-0000-0000-000000000002', :P1, 'Fees feel hidden');
insert into theme_observations (theme_id, observation_id, project_id) values
  ('7e000000-0000-0000-0000-000000000001', '0b000000-0000-0000-0000-000000000001', :P1),
  ('7e000000-0000-0000-0000-000000000001', '0b000000-0000-0000-0000-000000000002', :P1);
select api_link_canvas(:P1, null, 'figjam', 'FILEKEY1', 'Research board') as c \gset
select set_config('my.c', :'c', false);

-- 1. Rename, move, copy, and a bad op in one batch.
select api_canvas_apply(:'c', '[
  {"op":"rename_theme","nodeId":"1:1","themeId":"7e000000-0000-0000-0000-000000000001","name":"  Rebooking pain  "},
  {"op":"move","nodeId":"1:3","observationId":"0b000000-0000-0000-0000-000000000001","from":"7e000000-0000-0000-0000-000000000001","to":"7e000000-0000-0000-0000-000000000002"},
  {"op":"move","nodeId":"1:4","observationId":"0b000000-0000-0000-0000-000000000002","from":"7e000000-0000-0000-0000-000000000001","to":"7e000000-0000-0000-0000-000000000002","keep":true},
  {"op":"move","nodeId":"1:9","observationId":"not-a-uuid","to":"7e000000-0000-0000-0000-000000000002"},
  {"op":"rename_theme","nodeId":"1:2","themeId":"7e000000-0000-0000-0000-000000000002","name":"Trust"}
]'::jsonb) as r \gset
select set_config('my.r', :'r', false);
do $$
declare r jsonb := current_setting('my.r')::jsonb;
begin
  if jsonb_array_length(r) <> 5 then raise exception 'one answer per op: %', r; end if;
  if (select string_agg((e->>'applied'), ',' order by n) from jsonb_array_elements(r) with ordinality t(e, n))
     <> 'true,true,true,false,true' then raise exception 'applied flags wrong: %', r; end if;
  if (select name from themes where id = '7e000000-0000-0000-0000-000000000001') <> 'Rebooking pain' then
    raise exception 'rename not applied';
  end if;
  if (select string_agg(theme_id::text, ',' order by theme_id) from theme_observations
      where observation_id = '0b000000-0000-0000-0000-000000000001') <> '7e000000-0000-0000-0000-000000000002' then
    raise exception 'move should leave the old theme';
  end if;
  if (select count(*) from theme_observations where observation_id = '0b000000-0000-0000-0000-000000000002') <> 2 then
    raise exception 'Alt-drag copy should keep both themes';
  end if;
  if (select count(*) from canvas_sync_log) <> 3 then raise exception 'three changes logged'; end if;
  if exists (select 1 from canvas_sync_log where actor is distinct from auth.uid()) then
    raise exception 'log must name who made the change';
  end if;
end $$;
select 'ok: renames, moves and copies apply; a bad op is skipped, a no-op isn''t logged, and the rest still apply';

-- 2. Out of a theme into "Not in a theme yet".
select api_canvas_apply(:'c', '[
  {"op":"move","nodeId":"1:4","observationId":"0b000000-0000-0000-0000-000000000002","from":"7e000000-0000-0000-0000-000000000001","to":null}
]'::jsonb) as r \gset
do $$ begin
  if (select count(*) from theme_observations where observation_id = '0b000000-0000-0000-0000-000000000002'
      and theme_id = '7e000000-0000-0000-0000-000000000001') <> 0 then
    raise exception 'moving to no theme should leave the old theme';
  end if;
end $$;
select 'ok: a sticky moved out of every section leaves its theme';

-- 3. A new section with a new sticky, in one batch; a sticky in an existing section.
select api_canvas_apply(:'c', '[
  {"op":"create_theme","nodeId":"2:1","name":"Waiting times"},
  {"op":"create_observation","nodeId":"2:2","content":"Queues at the desk","themeNodeId":"2:1"},
  {"op":"create_observation","nodeId":"2:3","content":"Trusts the app more","themeId":"7e000000-0000-0000-0000-000000000002"},
  {"op":"create_theme","nodeId":"2:4","name":"   "},
  {"op":"create_observation","nodeId":"2:5","content":"Section gone","themeId":"7e000000-0000-0000-0000-0000000000ff"}
]'::jsonb) as r \gset
select set_config('my.r', :'r', false);
do $$
declare
  r jsonb := current_setting('my.r')::jsonb;
  v_theme uuid := (r->0->>'id')::uuid;
  v_obs uuid := (r->1->>'id')::uuid;
begin
  if (select string_agg((e->>'applied'), ',' order by n) from jsonb_array_elements(r) with ordinality t(e, n))
     <> 'true,true,true,false,true' then raise exception 'applied flags wrong: %', r; end if;
  if (select origin || '/' || validation_status || '/' || name from themes where id = v_theme)
     <> 'import/suggested/Waiting times' then raise exception 'new section should be a suggested theme'; end if;
  if (select origin || '/' || validation_status from observations where id = v_obs) <> 'import/suggested' then
    raise exception 'new sticky should be a suggested observation';
  end if;
  if (select validation_status from theme_observations where theme_id = v_theme and observation_id = v_obs)
     <> 'suggested' then raise exception 'new sticky should be suggested in its new section'; end if;
  if not exists (select 1 from theme_observations where theme_id = '7e000000-0000-0000-0000-000000000002'
                 and observation_id = (r->2->>'id')::uuid) then
    raise exception 'new sticky in an existing section should join it';
  end if;
  if exists (select 1 from theme_observations where observation_id = (r->4->>'id')::uuid) then
    raise exception 'a sticky in a gone section has no theme';
  end if;
  perform set_config('my.o', v_obs::text, false);
end $$;
select 'ok: new sections and stickies become suggestions, linked in the same batch';

-- 4. Editing words: only on a FigJam-made sticky still waiting for review.
select api_canvas_apply(:'c', jsonb_build_array(
  jsonb_build_object('op','edit_observation','observationId', current_setting('my.o'), 'content','Long queues at the desk'),
  jsonb_build_object('op','edit_observation','observationId','0b000000-0000-0000-0000-000000000001','content','Changed in FigJam')
)) as r \gset
do $$ begin
  if (select content from observations where id = current_setting('my.o')::uuid) <> 'Long queues at the desk' then
    raise exception 'draft sticky edit not applied';
  end if;
  if (select content from observations where id = '0b000000-0000-0000-0000-000000000001') <> 'People rebook on the phone' then
    raise exception 'an accepted observation must not change from FigJam';
  end if;
end $$;
select 'ok: a waiting sticky can be edited; accepted observations can''t';

-- 5. Outsiders.
reset role;
select set_config('request.jwt.claim.sub','bbbbbbbb-0000-0000-0000-000000000002',false);
set role authenticated;
do $$ begin
  begin
    perform api_canvas_apply(current_setting('my.c')::uuid, '[]'::jsonb);
    raise exception 'outsider applied';
  exception when no_data_found then null;
  end;
  if (select count(*) from canvas_sync_log) <> 0 then raise exception 'outsider reads the log'; end if;
end $$;
select 'ok: outsiders can''t change a board or read its log';
