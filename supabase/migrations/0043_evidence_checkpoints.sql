-- Migration: 0043_evidence_checkpoints
-- Version history for a source's evidence (Phase 1 of research version history).
--   - A checkpoint is a saved copy of ONE source's evidence: its quotes, their accept/reject
--     status and the links from those quotes to observations, themes, insights and so on.
--   - Kinds: 'auto' (first edit each day, before AI extraction, before a delete),
--     'named' (a person saved it), 'safety' (saved just before a restore, so a restore can
--     be undone).
--   - Restore (restore_evidence_checkpoint) saves a safety checkpoint first, then makes the
--     source match the checkpoint. Quotes come back with their original ids, so links, the
--     canvas and the API line up again. Themes and insights are never deleted by a restore.
--   - A checkpoint holds quote text, so a consent purge must scrub it: purge_participant()
--     is replaced below. Restore never brings back quotes of a withdrawn participant.
--   - Auto and safety checkpoints older than p_keep_days are removed whenever a new one is
--     saved for the same source, so no cron is needed. Named ones are kept until deleted.
--   - Read for members, rename and delete for editors, no direct insert: checkpoints are
--     written only by save_evidence_checkpoint().

create table if not exists public.evidence_checkpoints (
  id              uuid primary key default gen_random_uuid(),
  project_id      uuid not null references public.projects(id) on delete cascade,
  study_id        uuid,
  source_id       uuid not null,
  kind            text not null check (kind in ('auto', 'named', 'safety')),
  reason          text not null default 'manual'
                    check (reason in ('daily', 'before_ai', 'before_delete', 'before_restore', 'manual')),
  label           text check (label is null or char_length(label) between 1 and 120),
  -- { "evidence": [ evidence rows ], "links": [ evidence_links rows ] }
  snapshot        jsonb not null,
  quote_count     integer not null default 0,
  accepted_count  integer not null default 0,
  content_hash    text not null,
  created_by      uuid references auth.users(id) on delete set null,
  created_at      timestamptz not null default now(),
  foreign key (source_id, project_id)
    references public.research_sources(id, project_id) on delete cascade,
  check (kind <> 'named' or label is not null)
);

create index if not exists evidence_checkpoints_source_idx
  on public.evidence_checkpoints (source_id, created_at desc);
create index if not exists evidence_checkpoints_project_idx
  on public.evidence_checkpoints (project_id);

alter table public.evidence_checkpoints enable row level security;

create policy "project_member_read" on public.evidence_checkpoints
  for select to authenticated using (public.is_project_member(project_id));
create policy "project_editor_rename" on public.evidence_checkpoints
  for update to authenticated
  using (public.is_project_editor(project_id))
  with check (public.is_project_editor(project_id));
create policy "project_editor_delete" on public.evidence_checkpoints
  for delete to authenticated using (public.is_project_editor(project_id));

-- Only the label may change.
create or replace function public.prevent_checkpoint_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if coalesce(current_setting('resigna.scrubbing_history', true), '') = 'on' then
    return new;
  end if;
  if new.snapshot is distinct from old.snapshot
     or new.source_id is distinct from old.source_id
     or new.kind is distinct from old.kind
     or new.created_at is distinct from old.created_at then
    raise exception 'a checkpoint can only be renamed' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger evidence_checkpoints_immutable
  before update on public.evidence_checkpoints
  for each row execute function public.prevent_checkpoint_change();

-- Save --------------------------------------------------------------------------
-- Returns the new checkpoint's id, or null when nothing was saved (nothing changed since the
-- last checkpoint, or an auto checkpoint of that reason was saved recently).
create or replace function public.save_evidence_checkpoint(
  p_source_id  uuid,
  p_kind       text default 'auto',
  p_reason     text default 'daily',
  p_label      text default null,
  p_keep_days  integer default 30
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_project   uuid;
  v_study     uuid;
  v_evidence  jsonb;
  v_links     jsonb;
  v_snapshot  jsonb;
  v_hash      text;
  v_last_hash text;
  v_id        uuid;
begin
  select s.project_id, s.study_id into v_project, v_study
  from public.research_sources s where s.id = p_source_id;
  if v_project is null then
    raise exception 'source not found' using errcode = 'no_data_found';
  end if;
  if not public.is_project_editor(v_project) then
    raise exception 'not allowed' using errcode = 'insufficient_privilege';
  end if;
  if p_kind not in ('auto', 'named', 'safety') then
    raise exception 'unknown checkpoint kind' using errcode = 'invalid_parameter_value';
  end if;

  select coalesce(jsonb_agg(
           to_jsonb(e) - 'search' order by e.start_offset nulls last, e.created_at, e.id), '[]'::jsonb)
    into v_evidence
  from public.evidence e
  where e.source_id = p_source_id and e.project_id = v_project;

  select coalesce(jsonb_agg(to_jsonb(l) order by l.created_at, l.id), '[]'::jsonb)
    into v_links
  from public.evidence_links l
  join public.evidence e on e.id = l.evidence_id and e.project_id = l.project_id
  where e.source_id = p_source_id and e.project_id = v_project;

  -- The hash ignores updated_at and ids of links' bookkeeping so a no-op save is a no-op.
  v_snapshot := jsonb_build_object('evidence', v_evidence, 'links', v_links);
  v_hash := md5((
    select coalesce(jsonb_agg(x - 'updated_at' order by x ->> 'id'), '[]'::jsonb)::text
    from jsonb_array_elements(v_evidence) x
  ) || (
    select coalesce(jsonb_agg(x - 'updated_at' order by x ->> 'id'), '[]'::jsonb)::text
    from jsonb_array_elements(v_links) x
  ));

  if p_kind = 'auto' then
    select c.content_hash into v_last_hash
    from public.evidence_checkpoints c
    where c.source_id = p_source_id
    order by c.created_at desc limit 1;
    if v_last_hash = v_hash then
      return null;
    end if;
    if p_reason = 'daily' and exists (
      select 1 from public.evidence_checkpoints c
      where c.source_id = p_source_id and c.kind = 'auto' and c.reason = 'daily'
        and c.created_at > now() - interval '20 hours'
    ) then
      return null;
    end if;
    if p_reason = 'before_delete' and exists (
      select 1 from public.evidence_checkpoints c
      where c.source_id = p_source_id and c.kind = 'auto'
        and c.created_at > now() - interval '10 minutes'
    ) then
      return null;
    end if;
  end if;

  insert into public.evidence_checkpoints
    (project_id, study_id, source_id, kind, reason, label, snapshot,
     quote_count, accepted_count, content_hash, created_by)
  values
    (v_project, v_study, p_source_id, p_kind,
     case when p_kind = 'named' then 'manual' else p_reason end,
     case when p_kind = 'named' then btrim(p_label) else null end,
     v_snapshot,
     jsonb_array_length(v_evidence),
     (select count(*) from jsonb_array_elements(v_evidence) x where x ->> 'validation_status' = 'accepted'),
     v_hash, (select auth.uid()))
  returning id into v_id;

  -- Self-pruning: old auto and safety checkpoints of this source go.
  delete from public.evidence_checkpoints c
  where c.source_id = p_source_id
    and c.kind in ('auto', 'safety')
    and c.created_at < now() - make_interval(days => greatest(p_keep_days, 1));

  return v_id;
end;
$$;

revoke all on function public.save_evidence_checkpoint(uuid, text, text, text, integer) from public, anon;
grant execute on function public.save_evidence_checkpoint(uuid, text, text, text, integer) to authenticated;

-- Compare -----------------------------------------------------------------------
-- What a restore of this checkpoint would do, without doing it. Security invoker: RLS limits
-- everything to the caller's projects.
create or replace function public.evidence_checkpoint_diff(p_checkpoint_id uuid)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  c            public.evidence_checkpoints;
  v_now        jsonb;
  v_items      jsonb;
  v_back       integer;
  v_removed    integer;
  v_changed    integer;
  v_links_add  integer;
  v_links_drop integer;
  v_themes     jsonb;
  v_insights   jsonb;
begin
  select * into c from public.evidence_checkpoints where id = p_checkpoint_id;
  if c.id is null then
    raise exception 'checkpoint not found' using errcode = 'no_data_found';
  end if;

  create temporary table if not exists pg_temp.vh_now (
    id uuid, content text, status text
  ) on commit drop;
  truncate pg_temp.vh_now;
  insert into pg_temp.vh_now
  select e.id, e.content, e.validation_status
  from public.evidence e where e.source_id = c.source_id and e.project_id = c.project_id;

  create temporary table if not exists pg_temp.vh_then (
    id uuid, content text, status text, participant_id uuid
  ) on commit drop;
  truncate pg_temp.vh_then;
  insert into pg_temp.vh_then
  select (x ->> 'id')::uuid, x ->> 'content', x ->> 'validation_status', (x ->> 'participant_id')::uuid
  from jsonb_array_elements(c.snapshot -> 'evidence') x;

  select count(*) into v_back from pg_temp.vh_then t
    where not exists (select 1 from pg_temp.vh_now n where n.id = t.id)
      and public.checkpoint_participant_ok(t.participant_id);
  select count(*) into v_removed from pg_temp.vh_now n
    where not exists (select 1 from pg_temp.vh_then t where t.id = n.id);
  select count(*) into v_changed from pg_temp.vh_now n
    join pg_temp.vh_then t on t.id = n.id where n.status is distinct from t.status;

  select count(*) into v_links_drop
  from public.evidence_links l
  join pg_temp.vh_then t on t.id = l.evidence_id
  where not exists (
    select 1 from jsonb_array_elements(c.snapshot -> 'links') x where (x ->> 'id')::uuid = l.id);
  select count(*) into v_links_add
  from jsonb_array_elements(c.snapshot -> 'links') x
  where not exists (select 1 from public.evidence_links l where l.id = (x ->> 'id')::uuid);

  select coalesce(jsonb_agg(i order by i ->> 'op', i ->> 'content'), '[]'::jsonb) into v_items
  from (
    select * from (
      select jsonb_build_object('op', 'restored', 'id', t.id, 'content', left(t.content, 160),
               'to', t.status) as i
      from pg_temp.vh_then t
      where not exists (select 1 from pg_temp.vh_now n where n.id = t.id)
        and public.checkpoint_participant_ok(t.participant_id)
      union all
      select jsonb_build_object('op', 'removed', 'id', n.id, 'content', left(n.content, 160),
               'from', n.status)
      from pg_temp.vh_now n where not exists (select 1 from pg_temp.vh_then t where t.id = n.id)
      union all
      select jsonb_build_object('op', 'changed', 'id', n.id, 'content', left(n.content, 160),
               'from', n.status, 'to', t.status)
      from pg_temp.vh_now n join pg_temp.vh_then t on t.id = n.id
      where n.status is distinct from t.status
    ) q limit 200
  ) s;

  -- Themes and insights that lose quotes because those quotes are removed.
  select coalesce(jsonb_agg(jsonb_build_object('id', th.id, 'name', th.name, 'lose', k.lose)
                            order by k.lose desc), '[]'::jsonb) into v_themes
  from (
    select l.theme_id, count(*) as lose
    from public.evidence_links l
    where l.theme_id is not null and l.validation_status = 'accepted'
      and l.evidence_id in (select n.id from pg_temp.vh_now n
                            where not exists (select 1 from pg_temp.vh_then t where t.id = n.id))
    group by l.theme_id
  ) k join public.themes th on th.id = k.theme_id;

  select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'statement', left(i.statement, 140))), '[]'::jsonb)
    into v_insights
  from public.insights i
  where i.validation_status = 'accepted'
    and i.evidence_unavailable_reason is null
    and exists (
      select 1 from public.evidence_links l
      where l.insight_id = i.id and l.stance = 'supports' and l.validation_status = 'accepted'
        and l.evidence_id in (select n.id from pg_temp.vh_now n
                              where not exists (select 1 from pg_temp.vh_then t where t.id = n.id))
    )
    and not exists (
      select 1 from public.evidence_links l
      where l.insight_id = i.id and l.stance = 'supports' and l.validation_status = 'accepted'
        and l.evidence_id not in (select n.id from pg_temp.vh_now n
                                  where not exists (select 1 from pg_temp.vh_then t where t.id = n.id))
    );

  return jsonb_build_object(
    'checkpointId', c.id,
    'restored', v_back,
    'removed', v_removed,
    'statusChanged', v_changed,
    'linksRestored', v_links_add,
    'linksRemoved', v_links_drop,
    'items', v_items,
    'themes', v_themes,
    'insightsAtRisk', v_insights
  );
end;
$$;

-- A quote can come back only if its participant still exists and has not withdrawn consent.
create or replace function public.checkpoint_participant_ok(p_participant_id uuid)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select p_participant_id is null or exists (
    select 1 from public.participants p
    where p.id = p_participant_id and p.consent_status <> 'withdrawn'
  );
$$;

-- A saved user id can come back only while that user still exists (auth.users is not readable
-- by the app's role).
create or replace function public.checkpoint_user_exists(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_user_id is not null and exists (select 1 from auth.users u where u.id = p_user_id);
$$;

revoke all on function public.checkpoint_user_exists(uuid) from public, anon;
grant execute on function public.checkpoint_user_exists(uuid) to authenticated;

-- Restore -----------------------------------------------------------------------
create or replace function public.restore_evidence_checkpoint(p_checkpoint_id uuid)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  c         public.evidence_checkpoints;
  v_safety  uuid;
  v_diff    jsonb;
  v_removed integer;
  v_back    integer;
  v_changed integer;
begin
  select * into c from public.evidence_checkpoints where id = p_checkpoint_id for update;
  if c.id is null then
    raise exception 'checkpoint not found' using errcode = 'no_data_found';
  end if;
  if not public.is_project_editor(c.project_id) then
    raise exception 'not allowed' using errcode = 'insufficient_privilege';
  end if;

  v_diff := public.evidence_checkpoint_diff(p_checkpoint_id);

  -- 1. The way back: today's state, as a safety checkpoint (always saved, never deduped).
  v_safety := public.save_evidence_checkpoint(c.source_id, 'safety', 'before_restore', null, 30);

  -- 2. Quotes added since go (their links go with them).
  delete from public.evidence e
  where e.source_id = c.source_id and e.project_id = c.project_id
    and not exists (
      select 1 from jsonb_array_elements(c.snapshot -> 'evidence') x
      where (x ->> 'id')::uuid = e.id);
  get diagnostics v_removed = row_count;

  -- 3. Quotes that were deleted come back with their original ids.
  insert into public.evidence
    (id, project_id, source_id, participant_id, evidence_type, content, start_offset, end_offset,
     start_ms, end_ms, page_number, speaker, origin, validation_status, ai_rationale, ai_run_id,
     reviewed_by, reviewed_at, created_by, created_at)
  select r.id, r.project_id, r.source_id, r.participant_id, r.evidence_type, r.content,
         r.start_offset, r.end_offset, r.start_ms, r.end_ms, r.page_number, r.speaker, r.origin,
         r.validation_status, r.ai_rationale,
         case when exists (select 1 from public.ai_runs a where a.id = r.ai_run_id) then r.ai_run_id end,
         case when public.checkpoint_user_exists(r.reviewed_by) then r.reviewed_by end,
         r.reviewed_at,
         case when public.checkpoint_user_exists(r.created_by) then r.created_by end,
         r.created_at
  from jsonb_populate_recordset(null::public.evidence, c.snapshot -> 'evidence') r
  where not exists (select 1 from public.evidence e where e.id = r.id)
    and public.checkpoint_participant_ok(r.participant_id);
  get diagnostics v_back = row_count;

  -- 4. Accept/reject choices and attribution return.
  update public.evidence e
  set validation_status = r.validation_status,
      reviewed_by = case when public.checkpoint_user_exists(r.reviewed_by)
                         then r.reviewed_by end,
      reviewed_at = r.reviewed_at,
      speaker = r.speaker,
      participant_id = case when public.checkpoint_participant_ok(r.participant_id)
                            then r.participant_id else e.participant_id end
  from jsonb_populate_recordset(null::public.evidence, c.snapshot -> 'evidence') r
  where e.id = r.id
    and (e.validation_status is distinct from r.validation_status
         or e.speaker is distinct from r.speaker
         or e.participant_id is distinct from r.participant_id);
  get diagnostics v_changed = row_count;

  -- 5. Links: the ones made since go, the ones that existed come back when their target is
  --    still there.
  delete from public.evidence_links l
  where l.project_id = c.project_id
    and l.evidence_id in (select (x ->> 'id')::uuid from jsonb_array_elements(c.snapshot -> 'evidence') x)
    and not exists (
      select 1 from jsonb_array_elements(c.snapshot -> 'links') x where (x ->> 'id')::uuid = l.id);

  insert into public.evidence_links
    (id, project_id, evidence_id, observation_id, theme_id, insight_id, opportunity_id, decision_id,
     stance, note, origin, validation_status, ai_rationale, ai_run_id, reviewed_by, reviewed_at,
     created_by, created_at)
  select l.id, l.project_id, l.evidence_id, l.observation_id, l.theme_id, l.insight_id,
         l.opportunity_id, l.decision_id, l.stance, l.note, l.origin, l.validation_status,
         l.ai_rationale,
         case when exists (select 1 from public.ai_runs a where a.id = l.ai_run_id) then l.ai_run_id end,
         case when public.checkpoint_user_exists(l.reviewed_by) then l.reviewed_by end,
         l.reviewed_at,
         case when public.checkpoint_user_exists(l.created_by) then l.created_by end,
         l.created_at
  from jsonb_populate_recordset(null::public.evidence_links, c.snapshot -> 'links') l
  where exists (select 1 from public.evidence e where e.id = l.evidence_id)
    and not exists (select 1 from public.evidence_links x where x.id = l.id)
    and (l.observation_id is null or exists (select 1 from public.observations o where o.id = l.observation_id))
    and (l.theme_id is null or exists (select 1 from public.themes t where t.id = l.theme_id))
    and (l.insight_id is null or exists (select 1 from public.insights i where i.id = l.insight_id))
    and (l.opportunity_id is null or exists (select 1 from public.opportunities o where o.id = l.opportunity_id))
    and (l.decision_id is null or exists (select 1 from public.decisions d where d.id = l.decision_id))
  on conflict do nothing;

  return v_diff || jsonb_build_object('safetyCheckpointId', v_safety, 'applied', jsonb_build_object(
    'removed', v_removed, 'restored', v_back, 'statusChanged', v_changed));
end;
$$;

revoke all on function public.evidence_checkpoint_diff(uuid) from public, anon;
grant execute on function public.evidence_checkpoint_diff(uuid) to authenticated;
revoke all on function public.checkpoint_participant_ok(uuid) from public, anon;
grant execute on function public.checkpoint_participant_ok(uuid) to authenticated;
revoke all on function public.restore_evidence_checkpoint(uuid) from public, anon;
grant execute on function public.restore_evidence_checkpoint(uuid) to authenticated;

-- Consent purge scrubs history too ------------------------------------------------
-- Removes one participant's quotes (and the links to them) from every checkpoint of the
-- project. Security definer because checkpoints can only be renamed by editors; it checks
-- that the caller is an editor itself.
create or replace function public.scrub_checkpoints_for_participant(
  p_project_id uuid, p_participant_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_project_editor(p_project_id) then
    raise exception 'not allowed' using errcode = 'insufficient_privilege';
  end if;
  perform set_config('resigna.scrubbing_history', 'on', true);
  update public.evidence_checkpoints c
  set snapshot = jsonb_build_object(
        'evidence', coalesce((
          select jsonb_agg(x) from jsonb_array_elements(c.snapshot -> 'evidence') x
          where (x ->> 'participant_id') is distinct from p_participant_id::text), '[]'::jsonb),
        'links', coalesce((
          select jsonb_agg(l) from jsonb_array_elements(c.snapshot -> 'links') l
          where (l ->> 'evidence_id') not in (
            select x ->> 'id' from jsonb_array_elements(c.snapshot -> 'evidence') x
            where (x ->> 'participant_id') = p_participant_id::text)), '[]'::jsonb))
  where c.project_id = p_project_id
    and exists (
      select 1 from jsonb_array_elements(c.snapshot -> 'evidence') x
      where (x ->> 'participant_id') = p_participant_id::text);
  perform set_config('resigna.scrubbing_history', 'off', true);
end;
$$;

revoke all on function public.scrub_checkpoints_for_participant(uuid, uuid) from public, anon;
grant execute on function public.scrub_checkpoints_for_participant(uuid, uuid) to authenticated;

-- Same as 0011, plus: the purged participant's quotes (and links to them) are removed from
-- every checkpoint, and checkpoints of their own sources go with those sources.
create or replace function public.purge_participant(p_participant_id uuid)
returns text[]
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_project_id uuid;
  v_paths text[];
begin
  select p.project_id into v_project_id
  from public.participants p
  where p.id = p_participant_id;

  if v_project_id is null then
    raise exception 'participant not found' using errcode = 'no_data_found';
  end if;

  select coalesce(array_agg(s.storage_path) filter (where s.storage_path is not null), '{}')
    into v_paths
  from public.research_sources s
  where s.participant_id = p_participant_id and s.project_id = v_project_id;

  -- History first, while the evidence rows still say whose quotes they are.
  perform public.scrub_checkpoints_for_participant(v_project_id, p_participant_id);

  delete from public.research_sources
  where participant_id = p_participant_id and project_id = v_project_id;

  delete from public.evidence
  where participant_id = p_participant_id and project_id = v_project_id;

  delete from public.participants where id = p_participant_id;

  return v_paths;
end;
$$;

revoke all on function public.purge_participant(uuid) from public, anon;
grant execute on function public.purge_participant(uuid) to authenticated;
