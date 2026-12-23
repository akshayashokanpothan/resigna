'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Button } from '@/shared/components/Button';
import { Checkbox } from '@/shared/components/Choice';
import { Dialog } from '@/shared/components/Dialog';
import { Field } from '@/shared/components/Field';
import { Select, Textarea } from '@/shared/components/Input';
import { Notification } from '@/shared/components/Notification';
import { toast } from '@/shared/utils/toast';
import { TicketError, useCreateTicket, useLinearTeams } from '../hooks/use-tickets';

/** Make a Linear ticket from an insight. Quotes go in only if the researcher ticks the box. */
export function CreateTicketDialog({
  open,
  onClose,
  projectId,
  insightId,
  statement,
}: {
  open: boolean;
  onClose: () => void;
  projectId: string;
  insightId: string;
  statement: string;
}) {
  const teams = useLinearTeams(open);
  const create = useCreateTicket(projectId, insightId);
  const [teamId, setTeamId] = useState('');
  const [includeQuotes, setIncludeQuotes] = useState(false);
  const [note, setNote] = useState('');
  const [error, setError] = useState<TicketError | null>(null);

  const chosen = teamId || (teams.data?.length === 1 ? teams.data[0]!.id : '');
  const loadError = teams.error instanceof TicketError ? teams.error : null;
  const needsConnect = loadError?.code === 'not_connected' || loadError?.code === 'needs_reconnect';

  const submit = async () => {
    setError(null);
    try {
      const t = await create.mutateAsync({ teamId: chosen, includeQuotes, note });
      toast.success(`Ticket ${t.identifier ?? ''} created in Linear.`.replace('  ', ' '));
      onClose();
    } catch (e) {
      setError(
        e instanceof TicketError
          ? e
          : new TicketError('Something went wrong. Please try again.', null),
      );
    }
  };

  return (
    <Dialog open={open} onClose={onClose} title="Create a Linear ticket" description={statement}>
      <div className="flex flex-col gap-4">
        {(needsConnect || error?.code === 'not_connected' || error?.code === 'needs_reconnect') && (
          <Notification
            tone="warning"
            title="Linear is not connected"
            action={
              <Link
                href="/settings?tab=integrations"
                className="text-sm text-accent-text hover:underline"
              >
                Open Integrations
              </Link>
            }
          >
            {loadError?.message ?? error?.message}
          </Notification>
        )}
        {loadError && !needsConnect && (
          <Notification tone="warning" title="Could not load Linear">
            {loadError.message}
          </Notification>
        )}
        {error && error.code !== 'not_connected' && error.code !== 'needs_reconnect' && (
          <Notification tone="warning" title="Could not create the ticket">
            {error.message}
          </Notification>
        )}
        <Field label="Linear team" id="ticket-team">
          <Select value={chosen} onChange={(e) => setTeamId(e.target.value)} disabled={!teams.data}>
            <option value="">{teams.isLoading ? 'Loading teams…' : 'Choose a team'}</option>
            {(teams.data ?? []).map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} ({t.key})
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Note for the team" id="ticket-note" optional>
          <Textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        <Checkbox
          id="ticket-quotes"
          checked={includeQuotes}
          onChange={(e) => setIncludeQuotes(e.target.checked)}
          label="Include up to three supporting quotes"
          description="Quotes can identify a participant, and Linear is outside Resigna. By default the ticket only says how many quotes support the insight and links back here."
        />
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={create.isPending}>
            Cancel
          </Button>
          <Button onClick={submit} isLoading={create.isPending} disabled={!chosen || needsConnect}>
            Create ticket
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
