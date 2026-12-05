-- Migration: 0033_early_access_ai
-- Early-access AI: a workspace owner or admin can turn on a Sarvam-powered AI engine for
-- that workspace, after accepting a consent note (their interview text leaves Resigna for
-- Sarvam). Off by default. Who accepted it and when is recorded.
-- Uses the existing workspace_ai_settings policies: only owners and admins write, members read.

alter table public.workspace_ai_settings
  add column if not exists early_access_ai boolean not null default false,
  add column if not exists early_access_consented_at timestamptz,
  add column if not exists early_access_consented_by uuid references auth.users (id) on delete set null;

alter table public.workspace_ai_settings
  drop constraint if exists workspace_ai_settings_early_access_consent;
alter table public.workspace_ai_settings
  add constraint workspace_ai_settings_early_access_consent
  check (not early_access_ai or early_access_consented_at is not null);
