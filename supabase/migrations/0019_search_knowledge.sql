-- Migration: 0019_search_knowledge
-- Knowledge search (roadmap Phase 5 leftover, "5d"): one search over themes,
-- insights and evidence quotes for the Research page, next to the source
-- search of 0011. Same matching as search_research_sources (case-insensitive
-- substring), so what the page highlights is exactly what matched.
--
-- What is searchable:
--   themes   — accepted only (suggestions are reviewed on the Themes tab);
--   insights — accepted and draft (rejected and unreviewed AI suggestions
--              are left out, like the related-knowledge cards of 0016);
--   quotes   — accepted evidence, leaving out evidence from participants who
--              withdrew consent (the evidence's participant, else the
--              source's) (consent rule of 28 Nov 2026: kept, but
--              hidden in the app until purged).
--
-- Security invoker, so row-level security limits results to the caller's
-- projects. At most 20 rows per kind.

create or replace function search_knowledge(p_workspace_id uuid, p_term text)
returns table (
  kind text,
  id uuid,
  project_id uuid,
  source_id uuid,
  title text,
  snippet text,
  detail text,
  status text
)
language sql
stable
security invoker
set search_path = ''
as $$
  with q as (
    select
      lower(btrim(p_term)) as term,
      '%' || replace(replace(replace(btrim(p_term), '\', '\\'), '%', '\%'), '_', '\_') || '%' as pattern
  ),
  scoped as (
    select p.id from public.projects p where p.workspace_id = p_workspace_id
  )
  (
    select
      'theme'::text,
      t.id,
      t.project_id,
      null::uuid,
      t.name,
      t.description,
      (
        select count(*)::text
        from public.theme_observations tob
        where tob.theme_id = t.id and tob.validation_status = 'accepted'
      ),
      t.validation_status
    from public.themes t
    cross join q
    where t.project_id in (select id from scoped)
      and char_length(q.term) >= 2
      and t.validation_status = 'accepted'
      and (t.name ilike q.pattern or t.description ilike q.pattern)
    order by (t.name ilike q.pattern) desc, t.updated_at desc
    limit 20
  )
  union all
  (
    select
      'insight',
      i.id,
      i.project_id,
      null,
      i.statement,
      i.description,
      i.confidence,
      i.validation_status
    from public.insights i
    cross join q
    where i.project_id in (select id from scoped)
      and char_length(q.term) >= 2
      and i.validation_status in ('accepted', 'draft')
      and (i.statement ilike q.pattern or i.description ilike q.pattern)
    order by (i.validation_status = 'accepted') desc, (i.statement ilike q.pattern) desc, i.updated_at desc
    limit 20
  )
  union all
  (
    select
      'quote',
      e.id,
      e.project_id,
      e.source_id,
      -- Long evidence is cut to the part around the first match.
      case when char_length(e.content) <= 280 then e.content else (
        select
          (case when pos > 101 then '…' else '' end)
          || substr(e.content, greatest(1, pos - 100), char_length(q.term) + 200)
          || (case when pos + char_length(q.term) + 100 <= char_length(e.content) then '…' else '' end)
        from (select greatest(strpos(lower(e.content), q.term), 1) as pos) m
      ) end,
      s.title,
      coalesce(pa.label, e.speaker),
      e.validation_status
    from public.evidence e
    join public.research_sources s on s.id = e.source_id
    left join public.participants pa
      on pa.id = coalesce(e.participant_id, s.participant_id) and pa.project_id = e.project_id
    cross join q
    where e.project_id in (select id from scoped)
      and char_length(q.term) >= 2
      and e.validation_status = 'accepted'
      and (pa.id is null or pa.consent_status <> 'withdrawn')
      and e.content ilike q.pattern
    order by e.created_at desc
    limit 20
  );
$$;

revoke all on function search_knowledge(uuid, text) from public, anon;
grant execute on function search_knowledge(uuid, text) to authenticated;
