-- Migration: 0032_issue_reports
-- Early-access "Report an issue": a ticket per report, with up to 3 private
-- screenshots. Each report gets a reference number (shown as RSG-0042).
--
-- Who sees what
--   the reporter          their own reports
--   workspace owner/admin every report from that workspace
--   Resigna team          all rows, in the Supabase dashboard (service role)
-- Nobody edits or deletes a report from the app; the status is changed by the team.

create table if not exists public.issue_reports (
  id uuid primary key default gen_random_uuid(),
  ref_number bigint generated always as identity unique,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  workspace_id uuid references public.workspaces (id) on delete set null,
  category text not null
    check (category in ('bug', 'looks_wrong', 'ai_suggestions', 'slow_or_stuck', 'data_or_sign_in', 'idea', 'other')),
  priority text not null default 'medium'
    check (priority in ('low', 'medium', 'high', 'blocking')),
  title text not null check (char_length(title) between 3 and 140),
  description text not null check (char_length(description) between 10 and 4000),
  screenshot_paths text[] not null default '{}' check (cardinality(screenshot_paths) <= 3),
  page_url text check (char_length(page_url) <= 500),
  user_agent text check (char_length(user_agent) <= 500),
  release_channel text check (release_channel in ('ga', 'beta')),
  status text not null default 'new' check (status in ('new', 'seen', 'in_progress', 'fixed', 'closed')),
  created_at timestamptz not null default now()
);

create index if not exists issue_reports_user_idx on public.issue_reports (user_id, created_at desc);
create index if not exists issue_reports_workspace_idx on public.issue_reports (workspace_id, created_at desc);

alter table public.issue_reports enable row level security;

create policy "issue_reports_insert_own" on public.issue_reports
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and (workspace_id is null or public.is_workspace_member(workspace_id))
  );

create policy "issue_reports_read" on public.issue_reports
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or (workspace_id is not null and public.is_workspace_admin(workspace_id))
  );

-- Screenshots: private bucket, one folder per person: "<user_id>/<report_id>/<n>-<name>".
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'issue-screenshots', 'issue-screenshots', false, 5242880,
  array['image/png', 'image/jpeg', 'image/webp', 'image/gif']
)
on conflict (id) do nothing;

create policy "issue_screenshots_insert_own" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'issue-screenshots'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "issue_screenshots_read_own" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'issue-screenshots'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
