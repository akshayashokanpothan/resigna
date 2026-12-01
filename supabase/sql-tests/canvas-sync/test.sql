-- Phase 7b test: linking a FigJam board and saving its layout (migration 0024).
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
  ('0b000000-0000-0000-0000-000000000001', :P1, 'People rebook on the phone');

select api_link_canvas(:P1, null, 'figjam', 'FILEKEY1', 'Research board') as c1 \gset
select api_link_canvas(:P1, null, 'figjam', 'FILEKEY1', 'Renamed board') as c2 \gset
select case when :'c1' = :'c2' then 'ok: one canvas per FigJam file and project' else 1/0 || '' end;
select set_config('my.c', :'c1', false);
do $$ begin
  if (select name || '/' || kind from canvases) <> 'Renamed board/affinity_map' then raise exception 'name not kept'; end if;
end $$;
select 'ok: relinking keeps the canvas and updates its name';

select api_sync_canvas_nodes(:'c1', '[
  {"externalNodeId":"1:1","type":"theme","itemId":"7e000000-0000-0000-0000-000000000001","x":0,"y":0,"width":800,"height":600},
  {"externalNodeId":"1:2","type":"theme","itemId":"7e000000-0000-0000-0000-000000000002","x":900,"y":0,"width":800,"height":600},
  {"externalNodeId":"1:3","type":"observation","itemId":"0b000000-0000-0000-0000-000000000001","themeId":"7e000000-0000-0000-0000-000000000001","x":20,"y":60},
  {"externalNodeId":"1:4","type":"observation","itemId":"0b000000-0000-0000-0000-000000000001","themeId":"7e000000-0000-0000-0000-000000000002","x":920,"y":60},
  {"externalNodeId":"1:5","type":"observation","itemId":"0b000000-0000-0000-0000-000000000001","themeId":"7e000000-0000-0000-0000-000000000002","x":980,"y":60},
  {"externalNodeId":"1:6","type":"note","itemId":"0b000000-0000-0000-0000-000000000001"}
]'::jsonb) as n \gset
select case when :'n' = '4' then 'ok: two sections and two stickies saved; a duplicate and a note are skipped' else 1/0 || '' end;

select api_sync_canvas_nodes(:'c1', '[
  {"externalNodeId":"1:1","type":"theme","itemId":"7e000000-0000-0000-0000-000000000001","x":0,"y":0,"width":800,"height":600},
  {"externalNodeId":"1:3","type":"observation","itemId":"0b000000-0000-0000-0000-000000000001","themeId":"7e000000-0000-0000-0000-000000000001","x":50,"y":90}
]'::jsonb) as n \gset
do $$ begin
  if (select count(*) from canvas_nodes) <> 2 then raise exception 'removed stickies should leave the canvas'; end if;
  if (select sync_version || '/' || x from canvas_nodes where external_node_id = '1:3') <> '2/50' then
    raise exception 'a moved sticky should bump its version';
  end if;
  if (select sync_version from canvas_nodes where external_node_id = '1:1') <> 1 then
    raise exception 'an unmoved section keeps its version';
  end if;
  if (select count(*) from themes) <> 2 or (select count(*) from observations) <> 1 then
    raise exception 'taking a card off the board must not delete research';
  end if;
end $$;
select 'ok: the layout follows the board, and nothing in Resigna is deleted';

delete from themes where id = '7e000000-0000-0000-0000-000000000001';
do $$ begin
  if (select count(*) from canvas_nodes) <> 0 then raise exception 'deleting a theme removes its cards'; end if;
end $$;
select 'ok: deleting a theme removes its section and its stickies'' placement';

reset role;
select set_config('request.jwt.claim.sub','bbbbbbbb-0000-0000-0000-000000000002',false);
set role authenticated;
do $$ begin
  begin
    perform api_sync_canvas_nodes(current_setting('my.c')::uuid, '[]'::jsonb);
    raise exception 'outsider synced';
  exception when no_data_found then null;
  end;
  begin
    perform api_link_canvas('11111111-0000-0000-0000-000000000001', null, 'figjam', 'X', 'Mine');
    raise exception 'outsider linked';
  exception when insufficient_privilege then null;
  end;
end $$;
select 'ok: outsiders can''t link a board or save its layout';
