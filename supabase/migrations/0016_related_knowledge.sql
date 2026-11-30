-- Migration: 0016_related_knowledge
-- Connected knowledge (roadmap Phase 5a): for a theme or an insight, find the
-- themes and insights in the rest of the workspace that talk about the same
-- things, in this project's other studies and in other projects.
--
-- Matching is on words for now (decided 30 Nov 2026: words first, embeddings
-- later). A theme is read as its name, description and accepted observations;
-- an insight as its statement and description. Two items are related when
-- they share two or more stemmed words, or one that names either of them (a
-- theme's name, an insight's statement). The score is how much of both they
-- share: shared / sqrt(words in one × words in the other). The function is
-- security invoker, so row-level security limits it to what the caller can
-- see. An embeddings version can replace the body later and keep the same
-- columns.

create or replace function related_knowledge(p_kind text, p_id uuid, p_limit integer default 10)
returns table (
  kind          text,
  id            uuid,
  project_id    uuid,
  project_name  text,
  study_id      uuid,
  study_title   text,
  label         text,
  -- The item's text with shared words marked [[like this]], for showing why it matched.
  matched       text,
  shared        integer,
  score         real
)
language sql
stable
security invoker
set search_path = ''
as $$
  with noise as (
    -- Words every observation template uses ("People run into trouble with…"):
    -- sharing them says nothing about the topic.
    select tsvector_to_array(to_tsvector('english',
      'people person participant user users someone run trouble ask something better around ' ||
      'work own describe routine brings strong feelings expect way trying get done want need'
    )) as words
  ),
  docs as (
    select
      'theme'::text as kind,
      t.id,
      t.project_id,
      t.study_id,
      t.name as label,
      t.validation_status = 'accepted' as listed,
      t.name || '. ' || coalesce(t.description || '. ', '') || coalesce(obs.body, '') as body
    from public.themes t
    left join lateral (
      select string_agg(o.content, ' ' order by tob.position) as body
      from public.theme_observations tob
      join public.observations o on o.id = tob.observation_id
      where tob.theme_id = t.id and tob.validation_status = 'accepted'
    ) obs on true
    union all
    select
      'insight',
      i.id,
      i.project_id,
      i.study_id,
      i.statement,
      i.validation_status in ('accepted', 'draft'),
      i.statement || coalesce('. ' || i.description, '')
    from public.insights i
  ),
  words as (
    select
      d.*,
      array(
        select unnest(tsvector_to_array(to_tsvector('english', d.body)))
        except select unnest(noise.words)
      ) as lexemes,
      array(
        select unnest(tsvector_to_array(to_tsvector('english', d.label)))
        except select unnest(noise.words)
      ) as label_lexemes
    from docs d
    cross join noise
  ),
  me as (
    select w.kind, w.id, w.lexemes, w.label_lexemes, p.workspace_id
    from words w
    join public.projects p on p.id = w.project_id
    where w.kind = p_kind and w.id = p_id
  ),
  scored as (
    select
      w.*,
      cardinality(array(select unnest(w.lexemes) intersect select unnest(me.lexemes))) as shared,
      cardinality(w.lexemes) as n_words,
      cardinality(me.lexemes) as my_words,
      -- One shared word is enough when it names either item (a theme's name, an insight's statement).
      (w.label_lexemes && me.lexemes or me.label_lexemes && w.lexemes) as names_it,
      me.lexemes as my_lexemes
    from words w
    join public.projects p on p.id = w.project_id
    join me on me.workspace_id = p.workspace_id
    where w.listed
      and not (w.kind = me.kind and w.id = me.id)
      and cardinality(me.lexemes) > 0
  )
  select
    s.kind,
    s.id,
    s.project_id,
    p.name,
    s.study_id,
    st.title,
    s.label,
    ts_headline(
      'english',
      s.body,
      to_tsquery('simple', array_to_string(array(
        select quote_literal(l) from unnest(s.my_lexemes) l
      ), ' | ')),
      'StartSel=[[, StopSel=]], HighlightAll=true'
    ),
    s.shared,
    (s.shared / sqrt(greatest(s.n_words, 1) * greatest(s.my_words, 1)))::real
  from scored s
  join public.projects p on p.id = s.project_id
  left join public.studies st on st.id = s.study_id
  where s.shared >= 2 or (s.shared >= 1 and s.names_it)
  order by 10 desc, s.shared desc, s.label
  limit least(greatest(coalesce(p_limit, 10), 1), 50);
$$;

revoke all on function related_knowledge(text, uuid, integer) from public, anon;
grant execute on function related_knowledge(text, uuid, integer) to authenticated;
