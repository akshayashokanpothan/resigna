-- Migration: 0015_research_signals
-- Pattern cards (roadmap Phase 4): "Potential pattern detected, found in 3 of
-- 4 interviews". A card names a topic, the quotes it rests on and any that push
-- back, and the counts behind it (worked out by the server from those quotes,
-- never by a model). A person reviews the evidence, turns the card into a
-- theme, investigates it in search, or dismisses it. Cards are suggestions:
-- nothing here is a finding until a person acts on it.

create table if not exists research_signals (
  id                  uuid primary key default gen_random_uuid(),
  project_id          uuid not null references projects(id) on delete cascade,
  kind                text not null default 'pattern' check (kind in ('pattern')),
  -- The topic the pattern is about, as shown ("invoice", "Cash flow").
  topic               text not null check (char_length(topic) between 1 and 120),
  rationale           text not null check (char_length(rationale) between 1 and 600),
  status              text not null default 'open' check (status in ('open', 'dismissed', 'themed')),
  -- "Found in source_count of total_sources interviews, participant_count of total_participants people."
  source_count        integer not null check (source_count >= 0),
  total_sources       integer not null check (total_sources >= source_count),
  participant_count   integer not null check (participant_count >= 0),
  total_participants  integer not null check (total_participants >= 0),
  theme_id            uuid,
  ai_run_id           uuid,
  reviewed_by         uuid references auth.users(id) on delete set null,
  reviewed_at         timestamptz,
  created_by          uuid references auth.users(id) on delete set null,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  unique (id, project_id),
  foreign key (theme_id, project_id)
    references themes(id, project_id) on delete set null (theme_id),
  foreign key (ai_run_id, project_id)
    references ai_runs(id, project_id) on delete set null (ai_run_id),
  check (status = 'open' or reviewed_at is not null)
);

-- One card per topic per project, whatever its status: a dismissed pattern
-- isn't suggested again.
create unique index if not exists research_signals_topic_idx
  on research_signals (project_id, kind, lower(topic));
create index if not exists research_signals_project_idx
  on research_signals (project_id, status, created_at desc);

-- The quotes a card rests on (supports) and the ones that push back
-- (contradicts). Deleting a quote, for example when a participant is purged,
-- removes it from every card.
create table if not exists research_signal_evidence (
  signal_id           uuid not null,
  evidence_id         uuid not null,
  project_id          uuid not null,
  stance              text not null check (stance in ('supports', 'contradicts')),
  position            integer not null default 0,
  primary key (signal_id, evidence_id),
  foreign key (signal_id, project_id)
    references research_signals(id, project_id) on delete cascade,
  foreign key (evidence_id, project_id)
    references evidence(id, project_id) on delete cascade
);

select km_enable_project_rls(t) from unnest(array[
  'research_signals', 'research_signal_evidence'
]::regclass[]) t;

select km_add_updated_at_trigger('research_signals'::regclass);

select km_index_foreign_keys(t) from unnest(array[
  'research_signals', 'research_signal_evidence'
]::regclass[]) t;
