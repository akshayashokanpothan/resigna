-- Migration: 0020_opportunities_and_decisions
-- Roadmap Phase 6a (the Act layer). The tables for opportunities and
-- decisions already exist (0009); this adds the check that tells a researcher
-- when something they built on has lost its footing.
--
-- insight_support_risks(project) lists insights that opportunities or
-- decisions rest on and that no longer stand on evidence:
--   rejected     — the insight was dismissed after it was linked;
--   no_evidence  — no accepted supporting quote is left (directly or through
--                  the accepted observations of its themes) from a participant
--                  who hasn't withdrawn consent, and no reason was written for
--                  why evidence is unavailable.
-- Same evidence rule as insight_has_supporting_evidence() (0009), plus the
-- consent rule of 28 Nov 2026 (withdrawn consent hides evidence in the app).
-- Security invoker: row-level security limits it to the caller's projects.

create or replace function insight_support_risks(p_project_id uuid)
returns table (insight_id uuid, reason text)
language sql
stable
security invoker
set search_path = ''
as $$
  with used as (
    select oi.insight_id from public.opportunity_insights oi
    join public.opportunities o on o.id = oi.opportunity_id
    where oi.project_id = p_project_id and o.validation_status <> 'rejected'
    union
    select di.insight_id from public.decision_insights di where di.project_id = p_project_id
  ),
  supported as (
    -- Direct links.
    select l.insight_id
    from public.evidence_links l
    join public.evidence e on e.id = l.evidence_id
    join public.research_sources s on s.id = e.source_id
    left join public.participants pa
      on pa.id = coalesce(e.participant_id, s.participant_id) and pa.project_id = e.project_id
    where l.project_id = p_project_id
      and l.insight_id is not null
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
    where it.project_id = p_project_id
      and e.validation_status = 'accepted'
      and (pa.id is null or pa.consent_status <> 'withdrawn')
  )
  select
    i.id,
    case when i.validation_status = 'rejected' then 'rejected' else 'no_evidence' end
  from public.insights i
  where i.project_id = p_project_id
    and i.id in (select insight_id from used)
    and (
      i.validation_status = 'rejected'
      or (
        i.evidence_unavailable_reason is null
        and i.id not in (select insight_id from supported where insight_id is not null)
      )
    );
$$;

revoke all on function insight_support_risks(uuid) from public, anon;
grant execute on function insight_support_risks(uuid) to authenticated;
