-- Migration: 0038_findings_pages
-- Findings pages: a clean, read-only page of what the research found, for
-- people who do not work in the research (product, design, leadership).
--
--   findings_pages          One page: title, intro, a draft list of blocks and the
--                           last published copy. Only a researcher (member and up)
--                           edits; a viewer can read published pages.
--   Blocks (jsonb)          [{ id, kind, text?, ref? }] with kind heading | text |
--                           insight | opportunity | decision | artifact. Only
--                           accepted insights, opportunities and decisions can be
--                           added (trigger, for a clear error). Blocks hold ids; the
--                           words are read live at view time, so a withdrawn
--                           consent or a demoted insight disappears at once.
--   publish_findings_page   Copies the draft structure to "published". Edits to the
--                           structure go live only on publish.
--   findings_page_shares    Public links. Only the sha256 of the token is stored,
--                           so the link is shown once, at creation. Optional
--                           expiry and passcode (5 wrong tries lock the link for
--                           15 minutes). Revoked links answer "not found".
--   findings_public(...)    The one way in without signing in (granted to anon).
--   findings_page_view(...) The same sanitized page for a signed-in member
--                           (published, or the draft for an editor's preview).
--   Stats and reactions     Aggregate counts per day (no IP, no person), and a
--                           signed-in helpful / question mark per block.
--
-- What a page never shows: quotes unless the participant granted consent,
-- quotes from sensitive sources, dismissed quotes, names or emails (people
-- appear by code), audio, or any id that could be used to query other rows.
-- Plan limits (Free: one published page) wait for billing (migration 0030 is
-- not live yet); show_footer is the column that will carry the footer choice.

-- 1. Tables ----------------------------------------------------------------------

create table if not exists public.findings_pages (
  id            uuid primary key default gen_random_uuid(),
  project_id    uuid not null references public.projects(id) on delete cascade,
  title         text not null check (char_length(title) between 1 and 200),
  intro         text check (intro is null or char_length(intro) <= 5000),
  status        text not null default 'draft' check (status in ('draft', 'published')),
  draft_blocks  jsonb not null default '[]'::jsonb check (jsonb_typeof(draft_blocks) = 'array'),
  published     jsonb check (published is null or jsonb_typeof(published) = 'object'),
  published_at  timestamptz,
  show_footer   boolean not null default true,
  created_by    uuid references auth.users(id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (id, project_id),
  check (status <> 'published' or (published is not null and published_at is not null))
);

create index if not exists findings_pages_project_idx
  on public.findings_pages (project_id, updated_at desc);
select km_add_updated_at_trigger('public.findings_pages'::regclass);
select km_enable_project_rls('public.findings_pages'::regclass);

create table if not exists public.findings_page_shares (
  id             uuid primary key default gen_random_uuid(),
  page_id        uuid not null,
  project_id     uuid not null,
  token_hash     bytea not null unique,
  passcode_salt  text,
  passcode_hash  bytea,
  failed_tries   integer not null default 0,
  locked_until   timestamptz,
  expires_at     timestamptz,
  revoked_at     timestamptz,
  created_by     uuid references auth.users(id) on delete set null,
  created_at     timestamptz not null default now(),
  foreign key (page_id, project_id) references public.findings_pages(id, project_id) on delete cascade,
  check (expires_at is null or expires_at > created_at),
  check ((passcode_hash is null) = (passcode_salt is null))
);

select km_index_foreign_keys('public.findings_page_shares'::regclass);
alter table public.findings_page_shares enable row level security;
create policy "editor_read" on public.findings_page_shares for select to authenticated
  using (public.is_project_editor(project_id));
-- Links are made by create_findings_share() only; an editor can turn one off.
create policy "editor_update" on public.findings_page_shares for update to authenticated
  using (public.is_project_editor(project_id)) with check (public.is_project_editor(project_id));
create policy "editor_delete" on public.findings_page_shares for delete to authenticated
  using (public.is_project_editor(project_id));

create or replace function public.protect_findings_share()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.token_hash <> old.token_hash or new.page_id <> old.page_id
     or new.project_id <> old.project_id
     or new.passcode_hash is distinct from old.passcode_hash then
    raise exception 'a link''s token, page and passcode cannot change'
      using errcode = 'check_violation';
  end if;
  if old.revoked_at is not null and new.revoked_at is distinct from old.revoked_at then
    raise exception 'a revoked link stays revoked' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger findings_page_shares_protect
  before update on public.findings_page_shares
  for each row execute function public.protect_findings_share();

-- Aggregates only: no IP, no person. visitors holds a per-day hash and is
-- emptied as days pass.
create table if not exists public.findings_page_stats (
  page_id     uuid not null,
  project_id  uuid not null,
  day         date not null,
  views       integer not null default 0,
  uniques     integer not null default 0,
  expands     integer not null default 0,
  primary key (page_id, day),
  foreign key (page_id, project_id) references public.findings_pages(id, project_id) on delete cascade
);

create table if not exists public.findings_page_visitors (
  page_id       uuid not null references public.findings_pages(id) on delete cascade,
  day           date not null,
  visitor_hash  text not null,
  primary key (page_id, day, visitor_hash)
);

create table if not exists public.findings_page_expands (
  page_id     uuid not null,
  project_id  uuid not null,
  block_id    text not null check (char_length(block_id) <= 64),
  expands     integer not null default 0,
  primary key (page_id, block_id),
  foreign key (page_id, project_id) references public.findings_pages(id, project_id) on delete cascade
);

-- A signed-in viewer's mark on a block.
create table if not exists public.findings_page_reactions (
  page_id     uuid not null,
  project_id  uuid not null,
  block_id    text not null check (char_length(block_id) <= 64),
  user_id     uuid not null references auth.users(id) on delete cascade,
  kind        text not null check (kind in ('helpful', 'question')),
  created_at  timestamptz not null default now(),
  primary key (page_id, block_id, user_id),
  foreign key (page_id, project_id) references public.findings_pages(id, project_id) on delete cascade
);

select km_index_foreign_keys('public.findings_page_stats'::regclass);
select km_index_foreign_keys('public.findings_page_expands'::regclass);
select km_index_foreign_keys('public.findings_page_reactions'::regclass);

-- Read-only for editors; the functions below do the writing.
alter table public.findings_page_stats enable row level security;
alter table public.findings_page_visitors enable row level security;
alter table public.findings_page_expands enable row level security;
alter table public.findings_page_reactions enable row level security;
create policy "editor_read" on public.findings_page_stats for select to authenticated
  using (public.is_project_editor(project_id));
create policy "editor_read" on public.findings_page_expands for select to authenticated
  using (public.is_project_editor(project_id));
create policy "own_or_editor_read" on public.findings_page_reactions for select to authenticated
  using (user_id = (select auth.uid()) or public.is_project_editor(project_id));

-- 2. Only accepted work goes on a page ------------------------------------------

create or replace function public.check_findings_blocks()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  b jsonb;
  v_ref uuid;
  v_kind text;
  v_old_refs text[] := '{}';
  v_seen text[] := '{}';
begin
  if tg_op = 'UPDATE' then
    select coalesce(array_agg(x->>'id'), '{}') into v_old_refs
    from jsonb_array_elements(old.draft_blocks) x;
  end if;
  if jsonb_array_length(new.draft_blocks) > 100 then
    raise exception 'a findings page holds at most 100 blocks' using errcode = 'check_violation';
  end if;

  for b in select * from jsonb_array_elements(new.draft_blocks) loop
    v_kind := b->>'kind';
    if v_kind is null or v_kind not in ('heading', 'text', 'insight', 'opportunity', 'decision', 'artifact') then
      raise exception 'unknown block kind' using errcode = 'check_violation';
    end if;
    if coalesce(b->>'id', '') = '' or char_length(b->>'id') > 64 then
      raise exception 'every block needs an id' using errcode = 'check_violation';
    end if;
    if (b->>'id') = any (v_seen) then
      raise exception 'block ids must be unique' using errcode = 'check_violation';
    end if;
    v_seen := v_seen || (b->>'id');

    if v_kind in ('heading', 'text') then
      if char_length(coalesce(b->>'text', '')) not between 1 and 5000 then
        raise exception 'a % block needs text of up to 5000 characters', v_kind
          using errcode = 'check_violation';
      end if;
    -- Only blocks added now are checked, so a later demotion never blocks an edit.
    elsif not ((b->>'id') = any (v_old_refs)) then
      begin
        v_ref := (b->>'ref')::uuid;
      exception when others then
        raise exception 'a % block needs a reference', v_kind using errcode = 'check_violation';
      end;
      if v_kind = 'insight' and not exists (
        select 1 from public.insights i
        where i.id = v_ref and i.project_id = new.project_id and i.validation_status = 'accepted'
      ) then
        raise exception 'only accepted insights can go on a findings page' using errcode = 'check_violation';
      elsif v_kind = 'opportunity' and not exists (
        select 1 from public.opportunities o
        where o.id = v_ref and o.project_id = new.project_id and o.validation_status = 'accepted'
      ) then
        raise exception 'only accepted opportunities can go on a findings page' using errcode = 'check_violation';
      elsif v_kind = 'decision' and not exists (
        select 1 from public.decisions d
        where d.id = v_ref and d.project_id = new.project_id and d.status = 'accepted'
      ) then
        raise exception 'only accepted decisions can go on a findings page' using errcode = 'check_violation';
      elsif v_kind = 'artifact' and not exists (
        select 1 from public.artifacts a
        where a.id = v_ref and a.project_id = new.project_id and a.status <> 'archived'
      ) then
        raise exception 'that artifact cannot go on a findings page' using errcode = 'check_violation';
      end if;
    end if;
  end loop;
  return new;
end;
$$;

create trigger findings_pages_check_blocks
  before insert or update of draft_blocks on public.findings_pages
  for each row execute function public.check_findings_blocks();

-- 3. Publish and unpublish -------------------------------------------------------

create or replace function public.publish_findings_page(p_page_id uuid)
returns timestamptz
language plpgsql
set search_path = ''
as $$
declare
  v_page public.findings_pages%rowtype;
begin
  select * into v_page from public.findings_pages where id = p_page_id;
  if not found then
    raise exception 'page not found' using errcode = 'no_data_found';
  end if;
  update public.findings_pages
  set status = 'published',
      published = jsonb_build_object('title', v_page.title, 'intro', v_page.intro,
                                     'blocks', v_page.draft_blocks),
      published_at = now()
  where id = p_page_id
  returning published_at into v_page.published_at;
  if not found then
    raise exception 'you cannot publish this page' using errcode = 'insufficient_privilege';
  end if;
  return v_page.published_at;
end;
$$;

create or replace function public.unpublish_findings_page(p_page_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
begin
  update public.findings_pages
  set status = 'draft', published = null, published_at = null
  where id = p_page_id;
  if not found then
    raise exception 'you cannot unpublish this page' using errcode = 'insufficient_privilege';
  end if;
  -- A page that is not published has no live links.
  update public.findings_page_shares set revoked_at = now()
  where page_id = p_page_id and revoked_at is null;
end;
$$;

grant execute on function public.publish_findings_page(uuid) to authenticated;
grant execute on function public.unpublish_findings_page(uuid) to authenticated;
revoke all on function public.publish_findings_page(uuid) from public, anon;
revoke all on function public.unpublish_findings_page(uuid) from public, anon;

-- 4. Links ----------------------------------------------------------------------

-- Returns the token once; only its hash is kept.
create or replace function public.create_findings_share(
  p_page_id uuid,
  p_expires_at timestamptz default null,
  p_passcode text default null
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_page public.findings_pages%rowtype;
  v_token text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  v_salt text;
begin
  select * into v_page from public.findings_pages where id = p_page_id;
  if not found or not public.is_project_editor(v_page.project_id) then
    raise exception 'you cannot share this page' using errcode = 'insufficient_privilege';
  end if;
  if v_page.status <> 'published' then
    raise exception 'publish the page before sharing it' using errcode = 'check_violation';
  end if;
  if p_passcode is not null and char_length(p_passcode) not between 4 and 100 then
    raise exception 'a passcode needs 4 to 100 characters' using errcode = 'check_violation';
  end if;
  if p_passcode is not null then
    v_salt := gen_random_uuid()::text;
  end if;
  insert into public.findings_page_shares
    (page_id, project_id, token_hash, passcode_salt, passcode_hash, expires_at, created_by)
  values (
    p_page_id, v_page.project_id, sha256(convert_to(v_token, 'UTF8')), v_salt,
    case when p_passcode is null then null
         else sha256(convert_to(v_salt || p_passcode, 'UTF8')) end,
    p_expires_at, (select auth.uid())
  );
  return v_token;
end;
$$;

revoke all on function public.create_findings_share(uuid, timestamptz, text) from public, anon;
grant execute on function public.create_findings_share(uuid, timestamptz, text) to authenticated;

-- 5. What a page shows ------------------------------------------------------------

-- The words behind an insight, from quotes a person may be shown. Counts only
-- count those quotes, so a withdrawn participant also leaves the numbers.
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

-- The artifact as a read-only page shows it (same rules as shared_artifact).
create or replace function public.artifact_public_json(p_project_id uuid, p_artifact_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_artifact  public.artifacts%rowtype;
  v_version   public.artifact_versions%rowtype;
  v_cites     jsonb;
begin
  select a.* into v_artifact
  from public.artifacts a
  where a.id = p_artifact_id and a.project_id = p_project_id and a.status <> 'archived';
  if v_artifact.id is null or v_artifact.current_version_id is null then
    return null;
  end if;
  select v.* into v_version from public.artifact_versions v where v.id = v_artifact.current_version_id;

  select coalesce(jsonb_agg(c order by c->>'claim_path'), '[]'::jsonb) into v_cites
  from (
    select jsonb_build_object('claim_path', ac.claim_path, 'kind', 'insight', 'label', i.statement) as c
    from public.artifact_citations ac
    join public.insights i on i.id = ac.insight_id
    where ac.version_id = v_version.id and i.validation_status <> 'rejected'
    union all
    select jsonb_build_object('claim_path', ac.claim_path, 'kind', 'theme', 'label', t.name)
    from public.artifact_citations ac
    join public.themes t on t.id = ac.theme_id
    where ac.version_id = v_version.id and t.validation_status <> 'rejected'
    union all
    select jsonb_build_object('claim_path', ac.claim_path, 'kind', 'observation', 'label', o.content)
    from public.artifact_citations ac
    join public.observations o on o.id = ac.observation_id
    where ac.version_id = v_version.id and o.validation_status <> 'rejected'
    union all
    select jsonb_build_object('claim_path', ac.claim_path, 'kind', 'opportunity', 'label', op.title)
    from public.artifact_citations ac
    join public.opportunities op on op.id = ac.opportunity_id
    where ac.version_id = v_version.id and op.validation_status <> 'rejected'
    union all
    select jsonb_build_object(
      'claim_path', ac.claim_path, 'kind', 'evidence', 'label', e.content,
      'participant', p.label
    )
    from public.artifact_citations ac
    join public.evidence e on e.id = ac.evidence_id
    join public.research_sources rs on rs.id = e.source_id and rs.project_id = e.project_id
    left join public.participants p
      on p.id = coalesce(e.participant_id, rs.participant_id) and p.project_id = e.project_id
    where ac.version_id = v_version.id
      and e.validation_status <> 'rejected'
      and not rs.is_sensitive
      and (p.id is null or p.consent_status = 'granted')
  ) cites;

  return jsonb_build_object(
    'type', v_artifact.artifact_type,
    'title', v_artifact.title,
    'version', v_version.version,
    'updatedAt', v_version.created_at,
    'content', v_version.content - 'restoredFrom',
    'citations', v_cites
  );
end;
$$;

revoke all on function public.artifact_public_json(uuid, uuid) from public, anon, authenticated;

-- One block, as a viewer sees it, or null when it no longer stands.
create or replace function public.findings_render_block(p_project_id uuid, b jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_kind text := b->>'kind';
  v_id text := b->>'id';
  v_ref uuid;
  r jsonb;
begin
  if v_kind in ('heading', 'text') then
    return jsonb_build_object('id', v_id, 'kind', v_kind, 'text', b->>'text');
  end if;
  begin
    v_ref := (b->>'ref')::uuid;
  exception when others then
    return null;
  end;

  if v_kind = 'insight' then
    select jsonb_build_object(
      'id', v_id, 'kind', 'insight', 'statement', i.statement, 'description', i.description,
      'confidence', i.confidence, 'updatedAt', i.updated_at,
      'support', public.findings_insight_support(p_project_id, i.id)
    ) into r
    from public.insights i
    where i.id = v_ref and i.project_id = p_project_id and i.validation_status = 'accepted';
  elsif v_kind = 'opportunity' then
    select jsonb_build_object(
      'id', v_id, 'kind', 'opportunity', 'title', o.title, 'description', o.description,
      'opportunityKind', o.kind, 'priority', o.priority, 'updatedAt', o.updated_at
    ) into r
    from public.opportunities o
    where o.id = v_ref and o.project_id = p_project_id and o.validation_status = 'accepted';
  elsif v_kind = 'decision' then
    select jsonb_build_object(
      'id', v_id, 'kind', 'decision', 'title', d.title, 'rationale', d.rationale,
      'decidedAt', d.decided_at, 'updatedAt', d.updated_at
    ) into r
    from public.decisions d
    where d.id = v_ref and d.project_id = p_project_id and d.status = 'accepted';
  elsif v_kind = 'artifact' then
    r := public.artifact_public_json(p_project_id, v_ref);
    if r is not null then
      r := jsonb_build_object('id', v_id, 'kind', 'artifact', 'artifact', r,
                              'updatedAt', r->'updatedAt');
    end if;
  end if;
  return r;
end;
$$;

revoke all on function public.findings_render_block(uuid, jsonb) from public, anon, authenticated;

-- The whole page. p_use_draft = true is the author's preview.
create or replace function public.findings_render(p_page_id uuid, p_use_draft boolean)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_page public.findings_pages%rowtype;
  v_src jsonb;
  v_blocks jsonb;
  v_workspace text;
begin
  select pg.* into v_page
  from public.findings_pages pg
  join public.projects pr on pr.id = pg.project_id and pr.deleted_at is null
  where pg.id = p_page_id;
  if not found then
    return null;
  end if;
  if p_use_draft then
    v_src := jsonb_build_object('title', v_page.title, 'intro', v_page.intro,
                                'blocks', v_page.draft_blocks);
  elsif v_page.status = 'published' then
    v_src := v_page.published;
  end if;
  if v_src is null then
    return null;
  end if;

  select w.name into v_workspace
  from public.projects pr join public.workspaces w on w.id = pr.workspace_id
  where pr.id = v_page.project_id;

  select coalesce(jsonb_agg(rb order by ord), '[]'::jsonb) into v_blocks
  from (
    select t.ord, public.findings_render_block(v_page.project_id, t.b) as rb
    from jsonb_array_elements(v_src->'blocks') with ordinality as t(b, ord)
  ) x
  where rb is not null;

  return jsonb_build_object(
    'title', v_src->>'title',
    'intro', v_src->>'intro',
    'workspace', v_workspace,
    'publishedAt', v_page.published_at,
    'showFooter', v_page.show_footer,
    'blocks', v_blocks
  );
end;
$$;

revoke all on function public.findings_render(uuid, boolean) from public, anon, authenticated;

-- 6. The way in without signing in ------------------------------------------------

-- Returns null for an unknown, revoked, expired or unpublished link (the page
-- answers 404). Otherwise { status: 'ok' | 'passcode_required' | 'wrong_passcode'
-- | 'locked', page? }. p_visitor is an opaque per-day hash made by the server;
-- null means unique counts are skipped.
create or replace function public.findings_public(
  p_token text,
  p_passcode text default null,
  p_visitor text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_share public.findings_page_shares%rowtype;
  v_page jsonb;
  v_ok boolean;
begin
  if p_token is null or char_length(p_token) < 32 or char_length(p_token) > 200 then
    return null;
  end if;

  select s.* into v_share
  from public.findings_page_shares s
  join public.findings_pages pg on pg.id = s.page_id and pg.project_id = s.project_id
  where s.token_hash = sha256(convert_to(p_token, 'UTF8'))
    and s.revoked_at is null
    and (s.expires_at is null or s.expires_at > now())
    and pg.status = 'published';
  if not found then
    return null;
  end if;

  if v_share.passcode_hash is not null then
    if v_share.locked_until is not null and v_share.locked_until > now() then
      return jsonb_build_object('status', 'locked');
    end if;
    if p_passcode is null or p_passcode = '' then
      return jsonb_build_object('status', 'passcode_required');
    end if;
    v_ok := sha256(convert_to(v_share.passcode_salt || p_passcode, 'UTF8')) = v_share.passcode_hash;
    if not v_ok then
      update public.findings_page_shares
      set locked_until = case when failed_tries + 1 >= 5
                              then now() + interval '15 minutes' else locked_until end,
          -- the count starts again after a lock
          failed_tries = case when failed_tries + 1 >= 5 then 0 else failed_tries + 1 end
      where id = v_share.id;
      return jsonb_build_object('status', 'wrong_passcode');
    end if;
    update public.findings_page_shares set failed_tries = 0, locked_until = null
    where id = v_share.id and (failed_tries <> 0 or locked_until is not null);
  end if;

  v_page := public.findings_render(v_share.page_id, false);
  if v_page is null then
    return null;
  end if;

  perform public.findings_count_view(v_share.page_id, v_share.project_id, p_visitor);
  return jsonb_build_object('status', 'ok', 'page', v_page);
end;
$$;

create or replace function public.findings_count_view(p_page_id uuid, p_project_id uuid, p_visitor text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_new boolean := false;
begin
  delete from public.findings_page_visitors where day < current_date - 1;
  if p_visitor is not null and char_length(p_visitor) between 8 and 128 then
    insert into public.findings_page_visitors (page_id, day, visitor_hash)
    values (p_page_id, current_date, p_visitor)
    on conflict do nothing;
    v_new := found;
  end if;
  insert into public.findings_page_stats (page_id, project_id, day, views, uniques)
  values (p_page_id, p_project_id, current_date, 1, case when v_new then 1 else 0 end)
  on conflict (page_id, day) do update
    set views = public.findings_page_stats.views + 1,
        uniques = public.findings_page_stats.uniques + excluded.uniques;
end;
$$;

revoke all on function public.findings_count_view(uuid, uuid, text) from public, anon, authenticated;

-- "Someone opened the evidence on this block." Counts only.
create or replace function public.findings_record_expand(p_token text, p_block_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_share public.findings_page_shares%rowtype;
begin
  if p_token is null or char_length(p_token) < 32 or char_length(p_token) > 200
     or p_block_id is null or char_length(p_block_id) > 64 then
    return;
  end if;
  select s.* into v_share
  from public.findings_page_shares s
  join public.findings_pages pg on pg.id = s.page_id and pg.project_id = s.project_id
  where s.token_hash = sha256(convert_to(p_token, 'UTF8'))
    and s.revoked_at is null
    and (s.expires_at is null or s.expires_at > now())
    and pg.status = 'published'
    -- a link with a passcode only counts after the passcode was needed to see it
    and s.locked_until is null;
  if not found then
    return;
  end if;
  -- Only blocks that are on the published page count.
  if not exists (
    select 1 from public.findings_pages pg, jsonb_array_elements(pg.published->'blocks') x
    where pg.id = v_share.page_id and x->>'id' = p_block_id
  ) then
    return;
  end if;
  insert into public.findings_page_expands (page_id, project_id, block_id, expands)
  values (v_share.page_id, v_share.project_id, p_block_id, 1)
  on conflict (page_id, block_id) do update
    set expands = public.findings_page_expands.expands + 1;
  insert into public.findings_page_stats (page_id, project_id, day, expands)
  values (v_share.page_id, v_share.project_id, current_date, 1)
  on conflict (page_id, day) do update
    set expands = public.findings_page_stats.expands + 1;
end;
$$;

revoke all on function public.findings_public(text, text, text) from public;
revoke all on function public.findings_record_expand(text, text) from public;
grant execute on function public.findings_public(text, text, text) to anon, authenticated;
grant execute on function public.findings_record_expand(text, text) to anon, authenticated;

-- 7. A signed-in member's way in ----------------------------------------------------

-- Published page for any member (viewers included); the draft only for editors.
create or replace function public.findings_page_view(p_page_id uuid, p_draft boolean default false)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_project uuid;
begin
  select project_id into v_project from public.findings_pages where id = p_page_id;
  if v_project is null or not public.is_project_member(v_project) then
    return null;
  end if;
  if p_draft and not public.is_project_editor(v_project) then
    return null;
  end if;
  return public.findings_render(p_page_id, p_draft);
end;
$$;

revoke all on function public.findings_page_view(uuid, boolean) from public, anon;
grant execute on function public.findings_page_view(uuid, boolean) to authenticated;

-- Mark a block helpful or a question; null clears it.
create or replace function public.react_findings_block(p_page_id uuid, p_block_id text, p_kind text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_page public.findings_pages%rowtype;
  v_user uuid := (select auth.uid());
begin
  select * into v_page from public.findings_pages where id = p_page_id and status = 'published';
  if not found or v_user is null or not public.is_project_member(v_page.project_id) then
    raise exception 'you cannot react on this page' using errcode = 'insufficient_privilege';
  end if;
  if not exists (
    select 1 from jsonb_array_elements(v_page.published->'blocks') x where x->>'id' = p_block_id
  ) then
    raise exception 'that block is not on the page' using errcode = 'check_violation';
  end if;
  if p_kind is null then
    delete from public.findings_page_reactions
    where page_id = p_page_id and block_id = p_block_id and user_id = v_user;
  else
    insert into public.findings_page_reactions (page_id, project_id, block_id, user_id, kind)
    values (p_page_id, v_page.project_id, p_block_id, v_user, p_kind)
    on conflict (page_id, block_id, user_id) do update set kind = excluded.kind;
  end if;
end;
$$;

revoke all on function public.react_findings_block(uuid, text, text) from public, anon;
grant execute on function public.react_findings_block(uuid, text, text) to authenticated;
