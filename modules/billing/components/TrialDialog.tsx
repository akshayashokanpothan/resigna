'use client';

import { useState } from 'react';
import { Mail } from '@/shared/icons';
import { Button } from '@/shared/components/Button';
import { Dialog } from '@/shared/components/Dialog';
import { Field } from '@/shared/components/Field';
import { Input } from '@/shared/components/Input';
import { useBillingActions, friendly } from '../hooks/use-billing';
import { PLANS, TRIAL_DAYS } from '../domain/plans';

interface Props {
  open: boolean;
  onClose: () => void;
  workspaceId: string | undefined;
  workspaceName: string;
}

/**
 * Start the free Pro trial: no card. The owner gets a one-time code by email, enters it,
 * and the trial starts (Akshay, 9 Dec 2026).
 */
export function TrialDialog({ open, onClose, workspaceId, workspaceName }: Props) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="sm"
      title={`Try Pro free for ${TRIAL_DAYS} days`}
      description="No card needed. We email you a code to confirm it is you."
    >
      <TrialSteps onClose={onClose} workspaceId={workspaceId} workspaceName={workspaceName} />
    </Dialog>
  );
}

/** Mounted only while the dialog is open, so it starts fresh each time. */
function TrialSteps({ onClose, workspaceId, workspaceName }: Omit<Props, 'open'>) {
  const actions = useBillingActions(workspaceId, workspaceName);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);

  const send = () => {
    setError(null);
    actions.sendTrialCode.mutate(undefined, {
      onSuccess: (r) => setSentTo(r.sentTo),
      onError: (e) => setError(friendly(e.message)),
    });
  };
  const verify = () => {
    setError(null);
    actions.startTrial.mutate(code, {
      onSuccess: onClose,
      onError: (e) => setError(friendly(e.message)),
    });
  };
  const sending = actions.sendTrialCode.isPending;
  const verifying = actions.startTrial.isPending;

  return (
    <div className="flex flex-col gap-4">
      <ul className="flex flex-col gap-1.5 text-[13px] text-fg-secondary">
        {PLANS.pro.highlights.slice(0, 3).map((h) => (
          <li key={h}>• {h}</li>
        ))}
      </ul>

      {sentTo === null ? (
        <>
          {error && (
            <p role="alert" className="text-[13px] text-danger">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={onClose}>
              Not now
            </Button>
            <Button leadingIcon={Mail} onClick={send} isLoading={sending}>
              Email me a code
            </Button>
          </div>
        </>
      ) : (
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (code.length >= 6 && !verifying) verify();
          }}
        >
          <Field
            label="Code from your email"
            helperText={`Sent to ${sentTo}. It can take a minute to arrive.`}
            error={error ?? undefined}
          >
            <Input
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={8}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
              placeholder="6-digit code"
              autoFocus
            />
          </Field>
          <div className="flex items-center justify-between gap-2">
            <Button variant="ghost" type="button" onClick={send} isLoading={sending}>
              Send a new code
            </Button>
            <Button type="submit" isLoading={verifying} disabled={code.length < 6}>
              Start my trial
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
