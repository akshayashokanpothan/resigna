import 'server-only';
import { NextResponse } from 'next/server';
import {
  NotConfiguredError,
  ReconnectError,
} from '@/modules/integrations/meetings/meetings.server';
import { LinearAccessError } from './linear.server';

/** A ticket row as the browser sees it. */
export const TICKET_COLUMNS =
  'id, project_id, insight_id, tool, external_id, identifier, url, title, state_name, stage, last_synced_at, created_at';

export function ticketRow(r: Record<string, unknown>) {
  return {
    id: r.id,
    projectId: r.project_id,
    insightId: r.insight_id,
    tool: r.tool,
    externalId: r.external_id,
    identifier: r.identifier ?? null,
    url: r.url,
    title: r.title,
    stateName: r.state_name ?? null,
    stage: r.stage,
    lastSyncedAt: r.last_synced_at ?? null,
    createdAt: r.created_at,
  };
}

/** Linear errors as answers people can act on. */
export function ticketFailure(error: unknown, what: string) {
  if (error instanceof LinearAccessError) {
    return NextResponse.json({ error: error.message, code: error.code }, { status: 409 });
  }
  if (error instanceof ReconnectError) {
    return NextResponse.json(
      {
        error: `${error.message} Sign in to Linear again in Settings → Integrations.`,
        code: 'needs_reconnect',
      },
      { status: 409 },
    );
  }
  if (error instanceof NotConfiguredError) {
    return NextResponse.json({ error: error.message, code: 'not_configured' }, { status: 503 });
  }
  console.error(`[tickets] ${what}`, error);
  return NextResponse.json({ error: `Could not ${what}. Please try again.` }, { status: 502 });
}
