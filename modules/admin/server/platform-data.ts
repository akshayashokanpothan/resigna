import 'server-only';
import { createServerSupabaseClient } from '@/lib/supabase/server';

/** Typed reads for the platform admin pages. Each SQL function re-checks is_platform_admin(). */
async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(`${fn}: ${error.message}`);
  return data as T;
}

export interface CustomerRow {
  workspace_id: string;
  name: string;
  owner_email: string | null;
  plan: 'free' | 'pro' | 'atlas';
  status: 'none' | 'trialing' | 'active' | 'past_due' | 'canceled';
  billing_interval: 'month' | 'year' | null;
  seats: number | null;
  members: number;
  trial_ends_at: string | null;
  current_period_end: string | null;
  ai_runs_30d: number;
  ai_cost_30d: number;
  last_active: string | null;
  created_at: string;
  locked: boolean;
}

export interface CustomerDetail {
  workspace: { id: string; name: string; created_at: string; owner_email: string | null } | null;
  plan: {
    plan: string;
    status: string;
    billing_interval: string | null;
    seats: number | null;
    trial_ends_at: string | null;
    current_period_end: string | null;
    cancel_at_period_end: boolean;
    provider: string | null;
  } | null;
  lock: { reason: string; locked_at: string } | null;
  ai_settings: {
    ai_enabled: boolean;
    monthly_cap_usd: number | null;
    early_access_ai: boolean;
    deep_mode: string | null;
  } | null;
  members: {
    user_id: string;
    email: string;
    name: string | null;
    role: string;
    joined_at: string;
    last_sign_in_at: string | null;
  }[];
  ai: { runs: number; failed: number; cost_usd: number };
  transcription_minutes: number;
  projects: number;
  reports: {
    id: string;
    ref: number;
    title: string;
    status: string;
    priority: string;
    created_at: string;
  }[];
  events: { type: string; at: string }[];
  audit: { at: string; admin: string | null; action: string; reason: string | null }[];
}

export interface BillingOverview {
  mrr_inr: number;
  active: number;
  trialing: number;
  past_due: number;
  canceled: number;
  cancel_at_period_end: number;
  by_plan: { plan: string; count: number; mrr: number }[];
  trials_ending: { workspace_id: string; name: string; ends: string }[];
  events: {
    at: string;
    type: string;
    workspace_id: string | null;
    name: string | null;
    amount_inr: number | null;
  }[];
}

export interface AiOverview {
  runs: number;
  failed: number;
  cost_usd: number;
  minutes: number;
  by_provider: {
    provider: string;
    model: string;
    runs: number;
    failed: number;
    cost_usd: number;
  }[];
  by_task: { task: string; runs: number; failed: number }[];
  by_workspace: {
    workspace_id: string;
    name: string;
    runs: number;
    cost_usd: number;
    monthly_cap_usd: number | null;
    ai_enabled: boolean | null;
  }[];
  daily: { d: string; runs: number; cost: number }[];
  failures: {
    created_at: string;
    task: string;
    provider: string;
    error: string;
    workspace: string | null;
  }[];
}

export interface IssueReport {
  id: string;
  ref_number: number;
  title: string;
  description: string;
  category: string;
  priority: string;
  status: 'new' | 'seen' | 'in_progress' | 'fixed' | 'closed';
  page_url: string | null;
  release_channel: string;
  created_at: string;
  reporter_email: string | null;
  workspace_id: string | null;
  workspace_name: string | null;
}

export interface AccountRow {
  user_id: string;
  email: string;
  name: string | null;
  created_at: string;
  last_sign_in_at: string | null;
  confirmed: boolean;
  disabled: boolean;
  workspaces: number;
  is_admin: boolean;
}

export interface SystemHealth {
  jobs: { status: string; n: number }[];
  failed_jobs: { created_at: string; kind: string; attempts: number; error: string }[];
  connections: { provider: string; status: string; n: number }[];
  broken_connections: { provider: string; error: string; last_checked_at: string | null }[];
  emails: { kind: string; n: number }[];
  last_billing_event: string | null;
  last_analytics_event: string | null;
}

export interface AuditRow {
  at: string;
  admin_email: string | null;
  action: string;
  target_type: string;
  target_id: string | null;
  workspace_id: string | null;
  workspace_name: string | null;
  reason: string | null;
  detail: Record<string, unknown>;
}

export const getCustomers = (search: string, plan: string) =>
  rpc<CustomerRow[]>('admin_customers', { p_search: search, p_plan: plan });
export const getCustomerDetail = (id: string) =>
  rpc<CustomerDetail>('admin_customer_detail', { p_workspace: id });
export const getBillingOverview = () => rpc<BillingOverview>('admin_billing_overview');
export const getAiOverview = (days: number) =>
  rpc<AiOverview>('admin_ai_overview', { p_days: days });
export const getIssueReports = (status: string) =>
  rpc<IssueReport[]>('admin_issue_reports', { p_status: status });
export const getAccounts = (search: string) =>
  rpc<AccountRow[]>('admin_accounts', { p_search: search });
export const getSystemHealth = () => rpc<SystemHealth>('admin_system_health');
export const getAuditLog = (limit: number) =>
  rpc<AuditRow[]>('admin_audit_list', { p_limit: limit });

export type AdminRole = 'owner' | 'support' | 'analyst';

export interface TeamMember {
  user_id: string;
  email: string;
  role: AdminRole;
  created_at: string;
}
export interface Announcement {
  id: string;
  kind: 'info' | 'maintenance' | 'release';
  title: string;
  body: string;
  starts_at: string;
  ends_at: string | null;
  active: boolean;
  created_at: string;
}
export interface FeatureFlag {
  key: string;
  description: string;
  enabled: boolean;
  updated_at: string;
}
export interface EngineSwitch {
  engine: 'motif' | 'chorus';
  enabled: boolean;
  reason: string | null;
  updated_at: string;
}
export interface DataRequest {
  id: string;
  created_at: string;
  kind: 'export' | 'delete' | 'correction' | 'other';
  requester_email: string;
  workspace_id: string | null;
  workspace_name: string | null;
  status: 'received' | 'in_progress' | 'done' | 'rejected';
  due_at: string;
  note: string;
  completed_at: string | null;
}
export interface ConsentOverview {
  totals: Record<string, number>;
  workspaces: {
    workspace_id: string;
    name: string;
    participants: number;
    pending: number;
    withdrawn: number;
    limited: number;
  }[];
}
export interface AlertRow {
  severity: 'high' | 'medium';
  kind: string;
  title: string;
  detail: string;
  workspace_id: string | null;
  workspace_name: string | null;
  at: string | null;
}

async function table<T>(name: string, order: string): Promise<T[]> {
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from(name)
    .select('*')
    .order(order, { ascending: order === 'key' || order === 'engine' });
  if (error) throw new Error(`${name}: ${error.message}`);
  return (data ?? []) as T[];
}

export const getAdminRole = () => rpc<AdminRole>('admin_role');
export const getTeam = () => rpc<TeamMember[]>('admin_team');
export const getAnnouncements = () => rpc<Announcement[]>('admin_announcements');
export const getFeatureFlags = () => table<FeatureFlag>('platform_feature_flags', 'key');
export const getEngineSwitches = () => table<EngineSwitch>('platform_engine_switches', 'engine');
export const getDataRequests = () => rpc<DataRequest[]>('admin_data_requests');
export const getConsentOverview = () => rpc<ConsentOverview>('admin_consent_overview');
export const getAlerts = () => rpc<AlertRow[]>('admin_alerts');
