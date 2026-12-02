-- Phase 7d test: meeting connections keep tokens in Vault, visible only to their owner (migration 0026).
\set ON_ERROR_STOP 1
insert into auth.users (id, email) values
  ('aaaaaaaa-0000-0000-0000-000000000001','owner@example.com'),
  ('bbbbbbbb-0000-0000-0000-000000000002','other@example.com');
select set_config('request.jwt.claim.sub','aaaaaaaa-0000-0000-0000-000000000001',false);
set role authenticated;
\set P1 '''11111111-0000-0000-0000-000000000001'''
insert into projects (id, workspace_id, name) select :P1, w.id, 'Booking' from workspaces w where owner_id = auth.uid();

select meeting_connection_save('zoom', 'zoom-user-1', 'owner@example.com', 'Owner', array['a'], '{"accessToken":"t1"}') as c1 \gset
select meeting_connection_save('zoom', 'zoom-user-1', 'owner@example.com', 'Owner', array['a','b'], '{"accessToken":"t2"}') as c2 \gset
select set_config('my.c', :'c1', false);
do $$ begin
  if current_setting('my.c') is null then raise exception 'no id'; end if;
  if (select count(*) from meeting_connections) <> 1 then raise exception 'signing in again must reuse the connection'; end if;
  if meeting_connection_tokens(current_setting('my.c')::uuid) <> '{"accessToken":"t2"}' then raise exception 'tokens not replaced'; end if;
  if (select scopes from meeting_connections) <> array['a','b'] then raise exception 'scopes not updated'; end if;
end $$;
select case when :'c1' = :'c2' then 'ok: one connection per account; a new sign-in replaces its tokens' else 1/0 || '' end;

do $$ begin
  begin
    perform token_secret_id from meeting_connections;
  exception when insufficient_privilege then raise exception 'reading the secret id is fine (it is not the token)';
  end;
  begin
    perform 1 from vault.secrets;
    raise exception 'people must not read the vault';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into meeting_connections (provider, account_id) values ('zoom', 'x');
    raise exception 'connections are only made by meeting_connection_save';
  exception when insufficient_privilege then null;
  end;
  begin
    update meeting_connections set status = 'active', account_id = 'x';
    raise exception 'only auto-import settings can change';
  exception when insufficient_privilege then null;
  end;
  begin
    perform meeting_connection_tokens_admin(current_setting('my.c')::uuid);
    raise exception 'the admin read is for the daily job only';
  exception when insufficient_privilege then null;
  end;
end $$;
select 'ok: tokens stay in the vault; the table can''t be written directly';

update meeting_connections set auto_project_id = '11111111-0000-0000-0000-000000000001', auto_title_filter = 'interview';
do $$ begin
  begin
    update meeting_connections set auto_project_id = gen_random_uuid();
    raise exception 'auto-import into a project you are not in';
  exception when insufficient_privilege or foreign_key_violation or check_violation then null;
  end;
end $$;
select meeting_connection_store_tokens(:'c1', null, 'needs_reconnect', 'Zoom said the sign-in expired.');
do $$ begin
  if (select status || '/' || last_error || '/' || auto_title_filter from meeting_connections)
     <> 'needs_reconnect/Zoom said the sign-in expired./interview' then raise exception 'status not saved'; end if;
end $$;
select 'ok: auto-import goes only to your own projects; an expired sign-in is marked';

reset role;
select set_config('request.jwt.claim.sub','bbbbbbbb-0000-0000-0000-000000000002',false);
set role authenticated;
do $$ begin
  if (select count(*) from meeting_connections) <> 0 then raise exception 'others see the connection'; end if;
  begin
    perform meeting_connection_tokens(current_setting('my.c')::uuid);
    raise exception 'others read the tokens';
  exception when no_data_found then null;
  end;
  begin
    perform meeting_connection_store_tokens(current_setting('my.c')::uuid, 'x');
    raise exception 'others overwrite the tokens';
  exception when no_data_found then null;
  end;
  delete from meeting_connections;
end $$;
select 'ok: nobody else sees, reads or changes a connection';

reset role;
set role service_role;
do $$ begin
  if meeting_connection_tokens_admin(current_setting('my.c')::uuid) <> '{"accessToken":"t2"}' then raise exception 'job cannot read'; end if;
end $$;
reset role;
select set_config('request.jwt.claim.sub','aaaaaaaa-0000-0000-0000-000000000001',false);
set role authenticated;
delete from meeting_connections;
reset role;
do $$ begin
  if (select count(*) from vault.secrets) <> 0 then raise exception 'disconnecting must delete the stored tokens'; end if;
end $$;
select 'ok: the daily job can read tokens; disconnecting deletes them';
