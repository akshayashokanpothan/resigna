-- Migration: 0044_email_log
-- Platform emails (welcome, trial reminders, ...) are sent at most once per event. The
-- dedupe_key (for example 'welcome:<user id>' or 'trial-ending:<workspace id>:<trial end>')
-- is unique, so a repeated cron run or a second sign-in can't send the same email twice.
-- Only the service role reads or writes it: RLS is on and there are no policies.

create table if not exists email_log (
  id          uuid primary key default gen_random_uuid(),
  kind        text not null,
  dedupe_key  text not null unique,
  user_id     uuid references auth.users(id) on delete set null,
  workspace_id uuid references workspaces(id) on delete set null,
  sent_at     timestamptz not null default now()
);

alter table email_log enable row level security;
revoke all on email_log from anon, authenticated;
