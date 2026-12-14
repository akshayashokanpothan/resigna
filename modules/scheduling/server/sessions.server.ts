import 'server-only';
import { randomUUID } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  ReconnectError,
  accessToken,
  type ConnectionRow,
} from '@/modules/integrations/meetings/meetings.server';
import { CALENDAR_SCOPE, buildEventBody, meetUrlFromEvent } from '../domain/session';
import type { SessionInput } from '../types/scheduling.types';

const CALENDAR = 'https://www.googleapis.com/calendar/v3/calendars/primary/events';

/** The person needs to connect Google, or connect it again to allow Calendar. */
export class CalendarAccessError extends Error {
  constructor(
    message: string,
    readonly code: 'not_connected' | 'needs_calendar',
  ) {
    super(message);
  }
}

/** The caller's Google connection that is allowed to use Calendar. */
export async function calendarConnection(
  supabase: SupabaseClient,
): Promise<Pick<ConnectionRow, 'id' | 'provider'>> {
  const { data } = await supabase
    .from('meeting_connections')
    .select('id, provider, status, scopes')
    .eq('provider', 'google')
    .order('created_at', { ascending: true });
  const rows = (data ?? []) as {
    id: string;
    provider: 'google';
    status: string;
    scopes: string[];
  }[];
  if (rows.length === 0) {
    throw new CalendarAccessError(
      'Connect Google in Settings → Integrations first.',
      'not_connected',
    );
  }
  const ok = rows.find((r) => r.status === 'active' && r.scopes.includes(CALENDAR_SCOPE));
  if (!ok) {
    throw new CalendarAccessError(
      'Reconnect Google in Settings → Integrations to let Resigna use your calendar.',
      'needs_calendar',
    );
  }
  return { id: ok.id, provider: ok.provider };
}

async function call(token: string, method: string, url: string, body?: unknown) {
  const res = await fetch(url, {
    method,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (res.status === 401) throw new ReconnectError('Google sign-in expired.');
  if (res.status === 403) {
    throw new CalendarAccessError(
      'Google refused calendar access. Reconnect Google in Settings → Integrations.',
      'needs_calendar',
    );
  }
  // Deleting an event that is already gone is fine.
  if (method === 'DELETE' && (res.status === 404 || res.status === 410)) return {};
  if (!res.ok) throw new Error(`Google Calendar answered ${res.status}.`);
  return res.status === 204 ? {} : ((await res.json()) as Record<string, unknown>);
}

export interface CreatedEvent {
  eventId: string;
  meetUrl: string | null;
  connectionId: string;
}

/** Creates the event with a Meet link; Google emails the invite. */
export async function createEvent(
  supabase: SupabaseClient,
  input: SessionInput,
): Promise<CreatedEvent> {
  const connection = await calendarConnection(supabase);
  const token = await accessToken(supabase, connection);
  const event = await call(
    token,
    'POST',
    `${CALENDAR}?conferenceDataVersion=1&sendUpdates=all`,
    buildEventBody(input, randomUUID()),
  );
  return {
    eventId: String(event.id ?? ''),
    meetUrl: meetUrlFromEvent(event),
    connectionId: connection.id,
  };
}

/** Moves the event (and updates who it is for); Google tells the guest. */
export async function moveEvent(
  supabase: SupabaseClient,
  eventId: string,
  input: SessionInput,
): Promise<void> {
  const connection = await calendarConnection(supabase);
  const token = await accessToken(supabase, connection);
  await call(token, 'PATCH', `${CALENDAR}/${encodeURIComponent(eventId)}?sendUpdates=all`, {
    ...buildEventBody(input),
  });
}

/** Cancels the event; Google tells the guest. */
export async function cancelEvent(supabase: SupabaseClient, eventId: string): Promise<void> {
  const connection = await calendarConnection(supabase);
  const token = await accessToken(supabase, connection);
  await call(token, 'DELETE', `${CALENDAR}/${encodeURIComponent(eventId)}?sendUpdates=all`);
}
