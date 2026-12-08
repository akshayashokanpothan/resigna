-- Migration: 0040_study_brief_mode
-- A study can use the project brief (default) or stand on its own goal and
-- research questions. Off-limits topics from the brief apply either way:
-- that safeguard is never switched off per study.

alter table public.studies
  add column if not exists brief_mode text not null default 'inherit'
    check (brief_mode in ('inherit', 'own'));
