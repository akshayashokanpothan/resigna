'use client';

import { useState } from 'react';
import { Check, Copy, Mail } from '@/shared/icons';
import { Button } from '@/shared/components/Button';
import { Dialog } from '@/shared/components/Dialog';
import { Field } from '@/shared/components/Field';
import { Input, Select } from '@/shared/components/Input';
import { INVITE_ROLES, ROLE_INFO } from '../domain/roles';
import { teamErrorMessage } from '../domain/team-errors';
import { useTeamActions } from '../hooks/use-team';
import type { InviteRole } from '../types/workspace.types';

interface InviteDialogProps {
  open: boolean;
  onClose: () => void;
  workspaceId: string;
  workspaceName: string;
  /** Only the owner makes admins. */
  canMakeAdmins: boolean;
}

/**
 * Invite someone by email. After sending, the dialog shows the link too (shown once, never
 * stored), so it can be copied when email is not set up or the message goes astray.
 */
export function InviteDialog({
  open,
  onClose,
  workspaceId,
  workspaceName,
  canMakeAdmins,
}: InviteDialogProps) {
  const { invite } = useTeamActions(workspaceId);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<InviteRole>('member');
  const [error, setError] = useState<string | undefined>();
  const [sent, setSent] = useState<{ to: string; link: string; emailed: boolean } | null>(null);
  const [copied, setCopied] = useState(false);

  const roles = INVITE_ROLES.filter((r) => r !== 'admin' || canMakeAdmins);

  function close() {
    setEmail('');
    setRole('member');
    setError(undefined);
    setSent(null);
    setCopied(false);
    onClose();
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(undefined);
    try {
      const result = await invite.mutateAsync({ email, role });
      setSent({ to: email.trim().toLowerCase(), link: result.link, emailed: result.emailed });
    } catch (e) {
      setError(teamErrorMessage((e as Error).message));
    }
  }

  async function copy(link: string) {
    await navigator.clipboard?.writeText(link);
    setCopied(true);
  }

  return (
    <Dialog
      open={open}
      onClose={close}
      title={sent ? 'Invitation ready' : `Invite to ${workspaceName}`}
      description={
        sent
          ? sent.emailed
            ? `We emailed ${sent.to}. The link works for 7 days and only for that address.`
            : `Email is not set up on this server, so nothing was sent. Copy the link and send it to ${sent.to}.`
          : 'They get a link that works for 7 days, only for this email address.'
      }
    >
      {sent ? (
        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-2 rounded-control border border-border bg-layer-hover px-3 py-2">
            <code className="min-w-0 flex-1 truncate text-xs text-fg-secondary">{sent.link}</code>
            <Button
              size="sm"
              variant="secondary"
              leadingIcon={copied ? Check : Copy}
              onClick={() => void copy(sent.link)}
            >
              {copied ? 'Copied' : 'Copy link'}
            </Button>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setSent(null)}>
              Invite another
            </Button>
            <Button onClick={close}>Done</Button>
          </div>
        </div>
      ) : (
        <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
          <Field label="Email" error={error}>
            <Input
              type="email"
              autoComplete="off"
              placeholder="name@company.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </Field>
          <Field label="Role" helperText={ROLE_INFO[role].description}>
            <Select value={role} onChange={(e) => setRole(e.target.value as InviteRole)}>
              {roles.map((r) => (
                <option key={r} value={r}>
                  {ROLE_INFO[r].label}
                </option>
              ))}
            </Select>
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={close}>
              Cancel
            </Button>
            <Button
              type="submit"
              leadingIcon={Mail}
              isLoading={invite.isPending}
              loadingText="Inviting…"
              disabled={email.trim().length < 3}
            >
              Send invitation
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
