-- Pro trial needs a verified email code (Akshay, 9 Dec 2026).
--
-- The 7-day Pro trial (0030) stays no-card. It now also needs a one-time code sent to the
-- user's email. The app's server emails the code (Resend), keeps only a keyed hash of it,
-- checks it, then records a short proof here with the service role; start_workspace_trial()
-- uses that proof once.
-- It is also limited to one trial per person (user), not only per workspace, so creating
-- more workspaces does not give more trials.
--
-- 0. trial_codes: the emailed code (hashed), written only by the server
-- 1. trial_verifications: one fresh proof per user, written only by the server
-- 2. user_trials: who has already had a trial (backfilled from existing trials)
-- 3. start_workspace_trial(): checks the proof, once per user

create table if not exists trial_codes (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  code_hash  text not null,
  expires_at timestamptz not null,
  attempts   integer not null default 0,
  sent_at    timestamptz not null default now()
);
alter table trial_codes enable row level security;
revoke all on trial_codes from public, anon, authenticated;

create table if not exists trial_verifications (
  user_id     uuid primary key references auth.users (id) on delete cascade,
  verified_at timestamptz not null default now()
);
alter table trial_verifications enable row level security;
revoke all on trial_verifications from public, anon, authenticated;

create table if not exists user_trials (
  user_id      uuid primary key references auth.users (id) on delete cascade,
  workspace_id uuid references workspaces (id) on delete set null,
  started_at   timestamptz not null default now()
);
alter table user_trials enable row level security;
revoke all on user_trials from public, anon, authenticated;

-- People who already used a trial through their workspace keep that on record.
insert into user_trials (user_id, workspace_id, started_at)
select m.user_id, wp.workspace_id, now()
from workspace_plans wp
join workspace_members m on m.workspace_id = wp.workspace_id and m.role = 'owner'
where wp.trial_used
on conflict (user_id) do nothing;

create or replace function start_workspace_trial(p_workspace_id uuid)
returns timestamptz
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_ends timestamptz := now() + interval '7 days';
  v_user uuid := (select auth.uid());
begin
  if public.workspace_role(p_workspace_id) is distinct from 'owner' then
    raise exception 'only the workspace owner can start a trial' using errcode = '42501';
  end if;
  if exists (select 1 from public.workspace_plans where workspace_id = p_workspace_id and trial_used)
     or exists (select 1 from public.user_trials where user_id = v_user) then
    raise exception 'trial_used' using errcode = 'P0001';
  end if;
  if public.workspace_effective_plan(p_workspace_id) <> 'free' then
    raise exception 'already_paid' using errcode = 'P0001';
  end if;
  -- The emailed code must have been checked in the last 15 minutes. It works once.
  delete from public.trial_verifications
   where user_id = v_user and verified_at > now() - interval '15 minutes';
  if not found then
    raise exception 'not_verified' using errcode = 'P0001';
  end if;
  insert into public.user_trials (user_id, workspace_id) values (v_user, p_workspace_id);
  insert into public.workspace_plans (workspace_id, plan, status, trial_ends_at, trial_used)
  values (p_workspace_id, 'pro', 'trialing', v_ends, true)
  on conflict (workspace_id) do update
    set plan = 'pro', status = 'trialing', trial_ends_at = v_ends, trial_used = true;
  return v_ends;
end;
$$;
revoke all on function start_workspace_trial(uuid) from public, anon;
grant execute on function start_workspace_trial(uuid) to authenticated;

-- Can this person still start a trial? (Used to decide whether to show the offer.)
create or replace function trial_available()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select not exists (select 1 from public.user_trials where user_id = (select auth.uid()));
$$;
revoke all on function trial_available() from public, anon;
grant execute on function trial_available() to authenticated;
