-- 0043: how a workspace wants "needs deeper thinking" handled.
--
-- Resigna checks an AI task before it starts. When it needs more than the usual
-- thinking, it can use the deeper engine (Chorus, on Claude). This setting says
-- whether to ask first (the default, nothing is spent without a yes) or to switch
-- automatically while deep runs are left. Owners and admins change it through the
-- existing workspace_ai_settings policies.

alter table workspace_ai_settings
  add column if not exists deep_mode text not null default 'ask'
  check (deep_mode in ('ask', 'auto'));
