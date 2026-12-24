-- Migration: 0060_agent_runs_actions
-- Roadmap Phase 10b. Runs that use Chorus, write a findings introduction, check
-- their own claims and offer Linear tickets.
--
--   agent_runs.options         What was chosen when the run started (Chorus for
--                              insights, tickets, the claim check).
--   agent_runs.claims          Findings whose words go further than their quotes,
--                              with the wording Chorus suggests. A person decides.
--   agent_run_steps.kind       += 'review_tickets', the third stop.
--   findings_pages.intro_ai    The introduction an engine wrote, and the plain one
--                              it stands in for. Never part of the published page.
--   workspace_ai_settings      R-Agent's defaults: limit per run, use of Chorus.
--
--   findings_insight_support   A quote that pushes back on an insight counted as support when
--                              it also sat in the insight's theme. Now it does not.
--
-- Only adds columns and one allowed value, and corrects one count, so the version
-- of the app that is live keeps working. Tickets need no new rule here: insight_tickets already refuses
-- R-Agent's token (0059), so only a signed-in person can send one.

alter table public.agent_runs
  add column if not exists options jsonb not null default '{}'::jsonb
    check (jsonb_typeof(options) = 'object'),
  add column if not exists claims jsonb not null default '[]'::jsonb
    check (jsonb_typeof(claims) = 'array');

alter table public.agent_run_steps drop constraint if exists agent_run_steps_kind_check;
alter table public.agent_run_steps add constraint agent_run_steps_kind_check
  check (kind in (
    'access', 'read', 'themes', 'review_evidence',
    'insights', 'review_insights', 'findings', 'check', 'review_tickets'
  ));

alter table public.findings_pages
  add column if not exists intro_ai jsonb
    check (intro_ai is null or jsonb_typeof(intro_ai) = 'object');

alter table public.workspace_ai_settings
  add column if not exists agent_spend_limit_usd numeric(10, 2) not null default 0.60
    check (agent_spend_limit_usd between 0.10 and 20),
  add column if not exists agent_chorus_insights boolean not null default true,
  add column if not exists agent_chorus_check boolean not null default true;

-- Same as in 0038, except for the rule marked below.
create or replace function public.findings_insight_support(p_project_id uuid, p_insight_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with links as (
    select l.evidence_id, l.stance
    from public.evidence_links l
    where l.insight_id = p_insight_id and l.project_id = p_project_id
      and l.validation_status = 'accepted' and l.stance in ('supports', 'contradicts')
    union
    select l.evidence_id, l.stance
    from public.insight_themes it
    join public.theme_observations tobs
      on tobs.theme_id = it.theme_id and tobs.project_id = it.project_id
     and tobs.validation_status = 'accepted'
    join public.evidence_links l
      on l.observation_id = tobs.observation_id and l.project_id = it.project_id
     and l.validation_status = 'accepted' and l.stance in ('supports', 'contradicts')
    where it.insight_id = p_insight_id and it.project_id = p_project_id
      -- A quote someone accepted as pushing back on this insight never counts as support for it,
      -- even when it sits in the insight's theme.
      and not exists (
        select 1 from public.evidence_links d
        where d.insight_id = p_insight_id and d.evidence_id = l.evidence_id
          and d.validation_status = 'accepted' and d.stance = 'contradicts'
      )
  ),
  ev as (
    select e.id, e.content, e.source_id, ln.stance, p.label as participant,
           rs.title as source_title, rs.conducted_at, rs.created_at as source_created
    from links ln
    join public.evidence e on e.id = ln.evidence_id and e.project_id = p_project_id
    join public.research_sources rs on rs.id = e.source_id and rs.project_id = e.project_id
    left join public.participants p
      on p.id = coalesce(e.participant_id, rs.participant_id) and p.project_id = e.project_id
    where e.validation_status <> 'rejected'
      and not rs.is_sensitive
      and (p.id is null or p.consent_status = 'granted')
  ),
  supporting as (
    select distinct on (id) * from ev where stance = 'supports' order by id
  )
  select jsonb_build_object(
    'quotes', (select count(*) from supporting),
    'sources', (select count(distinct source_id) from supporting),
    'totalSources', (
      select count(*) from public.research_sources rs
      where rs.project_id = p_project_id and not rs.is_sensitive
    ),
    'contradicting', (select count(distinct id) from ev where stance = 'contradicts'
                        and id not in (select id from supporting)),
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'text', s.content, 'participant', s.participant, 'source', s.source_title,
        'date', coalesce(s.conducted_at::timestamptz, s.source_created)
      ) order by s.source_created, s.id)
      from (select * from supporting order by source_created, id limit 12) s
    ), '[]'::jsonb)
  );
$$;

revoke all on function public.findings_insight_support(uuid, uuid) from public, anon, authenticated;
