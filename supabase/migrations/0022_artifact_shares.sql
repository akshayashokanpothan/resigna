-- Migration: 0022_artifact_shares
-- Roadmap Phase 6d (export and share). A share link lets anyone with the link
-- read one artifact without signing in (decision P6-7): read-only, off until
-- someone creates a link, revocable, with an optional expiry.
--
--   artifact_shares
--     One row per link. The token is the only secret: 64 hex characters from
--     two random UUIDs (244 random bits). Project members create, list and
--     revoke links through row-level security; nobody else can see the table.
--
--   shared_artifact(token)
--     The one way in without signing in (granted to anon). Returns the
--     artifact's current version as JSON when the link is live (not revoked,
--     not expired, artifact not archived), else null. What it leaves out:
--       - quotes unless their participant granted consent (pending, limited
--         and withdrawn are left out), quotes from a sensitive source, and
--         dismissed quotes;
--       - citations of anything deleted or dismissed;
--       - every id, source and person: participants appear by code only.
--     Security definer, so it reads past RLS; it returns nothing but the
--     fields listed in the final select.

create table if not exists artifact_shares (
  id           uuid primary key default gen_random_uuid(),
  project_id   uuid not null,
  artifact_id  uuid not null,
  token        text not null unique
                 default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')
                 check (char_length(token) >= 32),
  expires_at   timestamptz,
  revoked_at   timestamptz,
  created_by   uuid references auth.users(id) on delete set null,
  created_at   timestamptz not null default now(),
  foreign key (artifact_id, project_id) references artifacts(id, project_id) on delete cascade,
  check (expires_at is null or expires_at > created_at)
);

select km_enable_project_rls('artifact_shares'::regclass);
select km_index_foreign_keys('artifact_shares'::regclass);

-- A link's token and artifact never change; only expiry and revocation do.
create or replace function protect_artifact_share()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.token <> old.token or new.artifact_id <> old.artifact_id
     or new.project_id <> old.project_id then
    raise exception 'a share link''s token and artifact cannot change'
      using errcode = 'check_violation';
  end if;
  if old.revoked_at is not null and new.revoked_at is distinct from old.revoked_at then
    raise exception 'a revoked link stays revoked' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger artifact_shares_protect
  before update on artifact_shares
  for each row execute function protect_artifact_share();

create or replace function shared_artifact(p_token text)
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
  if p_token is null or char_length(p_token) < 32 then
    return null;
  end if;

  select a.* into v_artifact
  from public.artifact_shares s
  join public.artifacts a on a.id = s.artifact_id and a.project_id = s.project_id
  where s.token = p_token
    and s.revoked_at is null
    and (s.expires_at is null or s.expires_at > now())
    and a.status <> 'archived';
  if v_artifact.id is null or v_artifact.current_version_id is null then
    return null;
  end if;

  select v.* into v_version
  from public.artifact_versions v
  where v.id = v_artifact.current_version_id;

  select coalesce(jsonb_agg(c order by c->>'claim_path'), '[]'::jsonb) into v_cites
  from (
    -- Insights, themes, observations and opportunities: their words, if still standing.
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
    -- Quotes: only from participants who granted consent (or none is linked),
    -- from sources that aren't sensitive, and not dismissed. Code only.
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

revoke all on function shared_artifact(text) from public;
grant execute on function shared_artifact(text) to anon, authenticated;
