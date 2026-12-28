'use client';

import { useState } from 'react';
import { Check, Copy, Mail } from '@/shared/icons';
import { Button } from '@/shared/components/Button';
import { Dialog } from '@/shared/components/Dialog';
import { Field } from '@/shared/components/Field';
import { Input } from '@/shared/components/Input';
import { DateInput } from '@/shared/components/DateInput';
import { cn } from '@/shared/utils/cn';
import { collaborationErrorMessage } from '../domain/collaboration-errors';
import { endOfDayIso, periodSummary } from '../domain/people';
import { useGuestActions } from '../hooks/use-collaboration';
import type { AccessPeriod, GuestRole } from '../types/collaboration.types';

const ROLES: { id: GuestRole; label: string; hint: string }[] = [
  { id: 'editor', label: 'Editor', hint: 'adds and edits evidence' },
  { id: 'viewer', label: 'Viewer', hint: 'read only, free' },
];

type PeriodChoice = '7' | '30' | 'custom' | 'none';
const PERIODS: { id: PeriodChoice; label: string }[] = [
  { id: '7', label: '7 days' },
  { id: '30', label: '30 days' },
  { id: 'custom', label: 'Custom date' },
  { id: 'none', label: 'No end' },
];

function Choice({
  selected,
  onClick,
  children,
}: {
  selected: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onClick}
      className={cn(
        'flex flex-1 flex-col items-center rounded-control border px-3 py-2 text-[13px] focus-ring',
        selected
          ? 'border-accent bg-accent-subtle text-fg'
          : 'border-border text-fg-secondary hover:bg-layer-hover',
      )}
    >
      {children}
    </button>
  );
}

interface ShareProjectDialogProps {
  open: boolean;
  onClose: () => void;
  projectId: string;
  projectName: string;
}

/**
 * Share ONE project with someone outside the workspace: email, Editor or Viewer, and how long
 * the access lasts. They see only this project. After sending, the link is shown once so it can
 * be copied when email is not set up.
 */
export function ShareProjectDialog({
  open,
  onClose,
  projectId,
  projectName,
}: ShareProjectDialogProps) {
  const { invite } = useGuestActions(projectId);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<GuestRole>('editor');
  const [choice, setChoice] = useState<PeriodChoice>('30');
  const [date, setDate] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [sent, setSent] = useState<{ to: string; link: string; emailed: boolean } | null>(null);
  const [copied, setCopied] = useState(false);

  const period: AccessPeriod | null =
    choice === 'none'
      ? { kind: 'none' }
      : choice === 'custom'
        ? endOfDayIso(date)
          ? { kind: 'until', until: endOfDayIso(date)! }
          : null
        : { kind: 'days', days: Number(choice) };

  function close() {
    setEmail('');
    setRole('editor');
    setChoice('30');
    setDate('');
    setError(undefined);
    setSent(null);
    setCopied(false);
    onClose();
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!period) return;
    setError(undefined);
    try {
      const result = await invite.mutateAsync({ email, role, period });
      setSent({ to: email.trim().toLowerCase(), link: result.link, emailed: result.emailed });
    } catch (e) {
      setError(collaborationErrorMessage((e as Error).message));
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
      title={sent ? 'Invitation ready' : `Share “${projectName}”`}
      description={
        sent
          ? sent.emailed
            ? `We emailed ${sent.to}. The link works for 7 days and only for that address.`
            : `Email is not set up on this server, so nothing was sent. Copy the link and send it to ${sent.to}.`
          : 'They see only this project. Not other projects, members or billing.'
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
              Share with someone else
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
          <div
            role="radiogroup"
            aria-label="Role in this project"
            className="flex flex-col gap-1.5"
          >
            <span className="text-[13px] font-medium text-fg">Role in this project</span>
            <div className="flex gap-2">
              {ROLES.map((r) => (
                <Choice key={r.id} selected={role === r.id} onClick={() => setRole(r.id)}>
                  <span className="font-medium">{r.label}</span>
                  <span className="text-xs text-fg-secondary">{r.hint}</span>
                </Choice>
              ))}
            </div>
          </div>
          <div role="radiogroup" aria-label="Access for" className="flex flex-col gap-1.5">
            <span className="text-[13px] font-medium text-fg">Access for</span>
            <div className="flex gap-2">
              {PERIODS.map((p) => (
                <Choice key={p.id} selected={choice === p.id} onClick={() => setChoice(p.id)}>
                  {p.label}
                </Choice>
              ))}
            </div>
            {choice === 'custom' && (
              <DateInput
                aria-label="End date"
                value={date}
                min={new Date().toISOString().slice(0, 10)}
                onChange={(e) => setDate(e.target.value)}
              />
            )}
            <p className="text-xs text-fg-secondary">
              {period ? periodSummary(period) : 'Pick an end date.'}
            </p>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={close}>
              Cancel
            </Button>
            <Button
              type="submit"
              leadingIcon={Mail}
              isLoading={invite.isPending}
              loadingText="Sending…"
              disabled={email.trim().length < 3 || !period}
            >
              Send invite
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
