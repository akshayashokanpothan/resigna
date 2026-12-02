import { MeetingRequestError } from '../meetings/client';
import type { MiroBoard, MiroImportResult } from './miro';

/**
 * Miro imports from the browser (Phase 7f part 2). The Miro sign-in stays on
 * the server; these routes use it for the person.
 */

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, init);
  } catch {
    throw new MeetingRequestError('Could not reach Resigna. Check your connection.', null);
  }
  const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) {
    const code = body.code === 'reconnect' || body.code === 'not_configured' ? body.code : null;
    throw new MeetingRequestError(
      typeof body.error === 'string' ? body.error : `Resigna answered ${response.status}.`,
      code,
    );
  }
  return body as T;
}

export const miroClient = {
  async boards(connectionId: string): Promise<MiroBoard[]> {
    return (
      await call<{ boards: MiroBoard[] }>(
        `/api/integrations/miro/connections/${connectionId}/boards`,
      )
    ).boards;
  },

  async importBoard(
    connectionId: string,
    input: { projectId: string; studyId: string | null; boardId: string },
  ): Promise<MiroImportResult> {
    return (
      await call<{ result: MiroImportResult }>(
        `/api/integrations/miro/connections/${connectionId}/import`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(input),
        },
      )
    ).result;
  },
};
