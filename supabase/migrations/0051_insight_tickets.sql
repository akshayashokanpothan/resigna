-- Migration: 0051_insight_tickets
-- Roadmap Phase 9d. A researcher turns an insight into a ticket in an issue
-- tracker (Linear now, Jira later) and sees its status on the insight.
--
--   meeting_connections.provider += 'linear', 'jira'
--     A tracker sign-in is kept like a meeting or Miro account (tokens in
--     Vault, owner only, the 0026 functions). Daily import is for meetings only.
--
--   insight_tickets
--     One row per ticket made from an insight: where it lives (tool, external
--     id, readable key such as AIN-12, link), the last status Resigna saw, and
--     when it was refreshed. Read for project members, write for editors.

alter table public.meeting_connections drop constraint if exists meeting_connections_provider_check;
alter table public.meeting_connections add constraint meeting_connections_provider_check
  check (provider in ('google', 'zoom', 'microsoft', 'miro', 'linear', 'jira'));

alter table public.meeting_connections drop constraint if exists meeting_connections_miro_no_auto_check;
alter table public.meeting_connections drop constraint if exists meeting_connections_no_auto_check;
alter table public.meeting_connections add constraint meeting_connections_no_auto_check
  check (provider in ('google', 'zoom', 'microsoft') or auto_project_id is null);

create table if not exists public.insight_tickets (
  id              uuid primary key default gen_random_uuid(),
  project_id      uuid not null references public.projects(id) on delete cascade,
  insight_id      uuid not null,
  tool            text not null check (tool in ('linear', 'jira')),
  external_id     text not null check (char_length(external_id) between 1 and 200),
  identifier      text check (identifier is null or char_length(identifier) <= 60),
  url             text not null check (char_length(url) between 1 and 1000),
  title           text not null check (char_length(title) between 1 and 300),
  state_name      text check (state_name is null or char_length(state_name) <= 100),
  stage           text not null default 'todo' check (stage in ('todo', 'doing', 'done', 'cancelled')),
  connection_id   uuid references public.meeting_connections(id) on delete set null,
  created_by      uuid references auth.users(id) on delete set null,
  last_synced_at  timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (tool, external_id),
  foreign key (insight_id, project_id) references public.insights(id, project_id) on delete cascade
);

create index if not exists insight_tickets_insight_idx on public.insight_tickets (insight_id);

select km_enable_project_rls('public.insight_tickets'::regclass);
select km_add_updated_at_trigger('public.insight_tickets'::regclass);
select km_index_foreign_keys('public.insight_tickets'::regclass);
