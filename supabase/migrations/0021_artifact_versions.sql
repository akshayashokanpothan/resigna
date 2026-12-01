-- Migration: 0021_artifact_versions
-- Roadmap Phase 6b (artifacts engine, personas first). The tables exist since
-- 0010: artifacts, append-only artifact_versions, and artifact_citations (one
-- row per thing a claim rests on, the claim named by a JSON Pointer into the
-- version's content). This adds:
--
--   save_artifact_version(artifact, content, citations, origin, ai_run)
--     Saves a new version, its citations and the artifact's current pointer
--     in one transaction. Version numbers come from a row lock on the
--     artifact, so two saves never get the same number. Restoring an old
--     version is a save of its content: history is never rewritten.
--
--   artifact_claim_risks(version)
--     One row per citation of that version that no longer holds:
--       deleted            — the cited item was deleted (every target is null);
--       rejected           — the cited insight, theme, observation, quote or
--                            opportunity was dismissed;
--       consent_withdrawn  — the cited quote comes from a participant who
--                            withdrew consent (the app hides it);
--       no_evidence        — the cited insight has no accepted supporting
--                            quote left from a participant who hasn't
--                            withdrawn, and no written reason why (same rule
--                            as insight_support_risks, 0020).
--
-- Quote text is never copied into a version's content (versions can't be
-- edited, so a copy could outlive a consent purge): a quote line cites the
-- evidence and the app reads its text live.
-- Both functions are security invoker: row-level security limits them to the
-- caller's projects.

create or replace function save_artifact_version(
  p_artifact_id uuid,
  p_content     jsonb,
  p_citations   jsonb default '[]'::jsonb,
  p_origin      text default 'human',
  p_ai_run_id   uuid default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_project uuid;
  v_next    integer;
  v_id      uuid;
begin
  if p_citations is null or jsonb_typeof(p_citations) <> 'array' then
    raise exception 'citations must be a JSON array' using errcode = 'invalid_parameter_value';
  end if;

  select a.project_id into v_project
  from public.artifacts a
  where a.id = p_artifact_id
  for update;
  if v_project is null then
    raise exception 'artifact not found' using errcode = 'no_data_found';
  end if;

  select coalesce(max(v.version), 0) + 1 into v_next
  from public.artifact_versions v
  where v.artifact_id = p_artifact_id;

  insert into public.artifact_versions (project_id, artifact_id, version, content, origin, ai_run_id, created_by)
  values (v_project, p_artifact_id, v_next, p_content, p_origin, p_ai_run_id, auth.uid())
  returning id into v_id;

  insert into public.artifact_citations
    (project_id, version_id, claim_path, insight_id, theme_id, observation_id, evidence_id, opportunity_id)
  select
    v_project, v_id, c->>'claim_path',
    nullif(c->>'insight_id', '')::uuid,
    nullif(c->>'theme_id', '')::uuid,
    nullif(c->>'observation_id', '')::uuid,
    nullif(c->>'evidence_id', '')::uuid,
    nullif(c->>'opportunity_id', '')::uuid
  from jsonb_array_elements(p_citations) c;

  update public.artifacts
  set current_version_id = v_id
  where id = p_artifact_id;

  return v_id;
end;
$$;

revoke all on function save_artifact_version(uuid, jsonb, jsonb, text, uuid) from public, anon;
grant execute on function save_artifact_version(uuid, jsonb, jsonb, text, uuid) to authenticated;

create or replace function artifact_claim_risks(p_version_id uuid)
returns table (citation_id uuid, claim_path text, reason text)
language sql
stable
security invoker
set search_path = ''
as $$
  with cites as (
    select c.*
    from public.artifact_citations c
    where c.version_id = p_version_id
  ),
  project as (
    select distinct project_id from cites
  ),
  supported as (
    -- Direct links.
    select l.insight_id
    from public.evidence_links l
    join public.evidence e on e.id = l.evidence_id
    join public.research_sources s on s.id = e.source_id
    left join public.participants pa
      on pa.id = coalesce(e.participant_id, s.participant_id) and pa.project_id = e.project_id
    where l.project_id in (select project_id from project)
      and l.insight_id in (select insight_id from cites)
      and l.stance = 'supports'
      and l.validation_status = 'accepted'
      and e.validation_status = 'accepted'
      and (pa.id is null or pa.consent_status <> 'withdrawn')
    union
    -- Through the accepted observations of the insight's themes.
    select it.insight_id
    from public.insight_themes it
    join public.theme_observations tob
      on tob.theme_id = it.theme_id and tob.validation_status = 'accepted'
    join public.evidence_links l
      on l.observation_id = tob.observation_id
     and l.stance = 'supports'
     and l.validation_status = 'accepted'
    join public.evidence e on e.id = l.evidence_id
    join public.research_sources s on s.id = e.source_id
    left join public.participants pa
      on pa.id = coalesce(e.participant_id, s.participant_id) and pa.project_id = e.project_id
    where it.project_id in (select project_id from project)
      and it.insight_id in (select insight_id from cites)
      and e.validation_status = 'accepted'
      and (pa.id is null or pa.consent_status <> 'withdrawn')
  ),
  judged as (
    select
      c.id,
      c.claim_path,
      case
        when num_nonnulls(c.insight_id, c.theme_id, c.observation_id, c.evidence_id, c.opportunity_id) = 0
          then 'deleted'
        when i.validation_status = 'rejected'
          or t.validation_status = 'rejected'
          or o.validation_status = 'rejected'
          or e.validation_status = 'rejected'
          or op.validation_status = 'rejected'
          then 'rejected'
        when pa.consent_status = 'withdrawn'
          then 'consent_withdrawn'
        when i.id is not null
          and i.evidence_unavailable_reason is null
          and i.id not in (select insight_id from supported where insight_id is not null)
          then 'no_evidence'
      end as reason
    from cites c
    left join public.insights i on i.id = c.insight_id
    left join public.themes t on t.id = c.theme_id
    left join public.observations o on o.id = c.observation_id
    left join public.evidence e on e.id = c.evidence_id
    left join public.research_sources s on s.id = e.source_id
    left join public.participants pa
      on pa.id = coalesce(e.participant_id, s.participant_id) and pa.project_id = e.project_id
    left join public.opportunities op on op.id = c.opportunity_id
  )
  select id, claim_path, reason from judged where reason is not null;
$$;

revoke all on function artifact_claim_risks(uuid) from public, anon;
grant execute on function artifact_claim_risks(uuid) to authenticated;
