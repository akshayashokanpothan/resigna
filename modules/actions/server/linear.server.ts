import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  ReconnectError,
  accessToken,
  type ConnectionRow,
} from '@/modules/integrations/meetings/meetings.server';
import { stageFromLinearType, type TicketStage } from '../domain/ticket';

/** The person has not connected Linear (or needs to sign in to it again). */
export class LinearAccessError extends Error {
  constructor(
    message: string,
    readonly code: 'not_connected' | 'needs_reconnect',
  ) {
    super(message);
  }
}

type Json = Record<string, unknown>;

/** The caller's active Linear connection. */
export async function linearConnection(
  supabase: SupabaseClient,
): Promise<Pick<ConnectionRow, 'id' | 'provider'>> {
  const { data } = await supabase
    .from('meeting_connections')
    .select('id, provider, status')
    .eq('provider', 'linear')
    .order('created_at', { ascending: true });
  const rows = (data ?? []) as { id: string; provider: 'linear'; status: string }[];
  if (rows.length === 0) {
    throw new LinearAccessError(
      'Connect Linear in Settings → Integrations first.',
      'not_connected',
    );
  }
  const ok = rows.find((r) => r.status === 'active');
  if (!ok) {
    throw new LinearAccessError(
      'Sign in to Linear again in Settings → Integrations.',
      'needs_reconnect',
    );
  }
  return { id: ok.id, provider: ok.provider };
}

async function gql(token: string, query: string, variables: Json = {}): Promise<Json> {
  const res = await fetch('https://api.linear.app/graphql', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, variables }),
  });
  if (res.status === 401) throw new ReconnectError('Linear sign-in expired.');
  if (!res.ok) throw new Error(`Linear answered ${res.status}.`);
  const json = (await res.json()) as { data?: Json; errors?: { message?: string }[] };
  if (json.errors?.length)
    throw new Error(json.errors[0]?.message ?? 'Linear refused the request.');
  return json.data ?? {};
}

export interface LinearTeam {
  id: string;
  key: string;
  name: string;
}

export async function listTeams(supabase: SupabaseClient): Promise<LinearTeam[]> {
  const token = await accessToken(supabase, await linearConnection(supabase));
  const data = await gql(token, '{ teams(first: 100) { nodes { id key name } } }');
  return ((data.teams as { nodes?: LinearTeam[] } | undefined)?.nodes ?? []).map((t) => ({
    id: t.id,
    key: t.key,
    name: t.name,
  }));
}

export interface CreatedIssue {
  externalId: string;
  identifier: string;
  url: string;
  title: string;
  stateName: string | null;
  stage: TicketStage;
  connectionId: string;
}

export async function createIssue(
  supabase: SupabaseClient,
  input: { teamId: string; title: string; description: string },
): Promise<CreatedIssue> {
  const connection = await linearConnection(supabase);
  const token = await accessToken(supabase, connection);
  const data = await gql(
    token,
    `mutation($input: IssueCreateInput!) {
       issueCreate(input: $input) {
         success
         issue { id identifier url title state { name type } }
       }
     }`,
    { input },
  );
  const create = data.issueCreate as { success?: boolean; issue?: Json } | undefined;
  const issue = create?.issue as
    | {
        id: string;
        identifier: string;
        url: string;
        title: string;
        state?: { name?: string; type?: string };
      }
    | undefined;
  if (!create?.success || !issue) throw new Error('Linear did not create the ticket.');
  return {
    externalId: issue.id,
    identifier: issue.identifier,
    url: issue.url,
    title: issue.title,
    stateName: issue.state?.name ?? null,
    stage: stageFromLinearType(issue.state?.type),
    connectionId: connection.id,
  };
}

export interface IssueState {
  externalId: string;
  stateName: string | null;
  stage: TicketStage;
}

/** The current status of tickets, by Linear issue id. A ticket deleted in Linear comes back as cancelled. */
export async function issueStates(supabase: SupabaseClient, ids: string[]): Promise<IssueState[]> {
  if (ids.length === 0) return [];
  const token = await accessToken(supabase, await linearConnection(supabase));
  const data = await gql(
    token,
    `query($ids: [ID!]) { issues(first: 100, filter: { id: { in: $ids } }) { nodes { id state { name type } } } }`,
    { ids },
  );
  const nodes =
    (
      data.issues as
        { nodes?: { id: string; state?: { name?: string; type?: string } }[] } | undefined
    )?.nodes ?? [];
  const byId = new Map(nodes.map((n) => [n.id, n]));
  return ids.map((id) => {
    const n = byId.get(id);
    return n
      ? {
          externalId: id,
          stateName: n.state?.name ?? null,
          stage: stageFromLinearType(n.state?.type),
        }
      : { externalId: id, stateName: 'Removed in Linear', stage: 'cancelled' as const };
  });
}
