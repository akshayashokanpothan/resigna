'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle2, Plug, ShieldCheck, XCircle } from '@/shared/icons';
import { Button } from '@/shared/components/Button';
import { EmptyState } from '@/shared/components/EmptyState';
import { Field } from '@/shared/components/Field';
import { Input } from '@/shared/components/Input';
import { RetryButton } from '@/shared/components/RetryButton';
import { Skeleton } from '@/shared/components/Skeleton';
import { ROUTES } from '@/shared/constants/routes';
import { normalizeUserCode } from '../domain/api.domain';
import { useDeviceDecision, useDeviceRequest } from '../hooks/use-api-tokens';

/**
 * Plugin sign-in approval (7a, P7-2). The plugin shows a code and opens this
 * page; the person checks the code matches and approves while signed in.
 */
export function ConnectApproval({ code }: { code: string | null }) {
  const userCode = normalizeUserCode(code);
  if (!userCode) return <EnterCode invalid={code !== null} />;
  return <Approve userCode={userCode} />;
}

function Frame({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-6 px-6 py-16 max-sm:px-4">
      {children}
    </div>
  );
}

function EnterCode({ invalid }: { invalid: boolean }) {
  const router = useRouter();
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | undefined>(
    invalid ? 'That code doesn’t look right. It has eight letters, like BCDF-GHJK.' : undefined,
  );

  return (
    <Frame>
      <header>
        <h1 className="text-2xl font-semibold tracking-tight text-fg">Connect a plugin</h1>
        <p className="mt-1 type-body-sm text-fg-secondary">
          Type the code your Resigna plugin is showing.
        </p>
      </header>
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          const next = normalizeUserCode(value);
          if (!next) {
            setError('That code doesn’t look right. It has eight letters, like BCDF-GHJK.');
            return;
          }
          router.push(ROUTES.connectCode(next));
        }}
      >
        <Field label="Code" error={error}>
          <Input
            value={value}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            placeholder="BCDF-GHJK"
            className="font-mono uppercase tracking-widest"
            onChange={(e) => {
              setValue(e.target.value);
              setError(undefined);
            }}
          />
        </Field>
        <Button type="submit">Continue</Button>
      </form>
    </Frame>
  );
}

function Approve({ userCode }: { userCode: string }) {
  const request = useDeviceRequest(userCode);
  const decide = useDeviceDecision(userCode);

  if (request.isLoading) {
    return (
      <Frame>
        <div role="status" className="flex flex-col gap-3">
          <span className="sr-only">Loading the sign-in request</span>
          <Skeleton className="h-8 w-2/3" />
          <Skeleton className="h-32 w-full" />
        </div>
      </Frame>
    );
  }
  if (request.isError) {
    return (
      <Frame>
        <p className="type-body-sm text-fg-secondary">Could not load this sign-in request.</p>
        <RetryButton onClick={() => void request.refetch()} />
      </Frame>
    );
  }

  const req = request.data;
  if (!req || req.status === 'expired' || req.status === 'used') {
    return (
      <Frame>
        <EmptyState
          icon={XCircle}
          title={req ? 'This code has expired' : 'No sign-in found for this code'}
          description="Codes work for 10 minutes and only once. Start the sign-in again from the plugin to get a new code."
          action={
            <Button variant="secondary" onClick={() => window.location.assign(ROUTES.connect)}>
              Enter another code
            </Button>
          }
        />
      </Frame>
    );
  }
  if (req.status === 'approved') {
    return (
      <Frame>
        <EmptyState
          icon={CheckCircle2}
          title={`${req.clientName} is connected`}
          description="Go back to the plugin; it signs in by itself. You can disconnect it any time in Settings → Integrations."
        />
      </Frame>
    );
  }
  if (req.status === 'denied') {
    return (
      <Frame>
        <EmptyState
          icon={XCircle}
          title="Sign-in denied"
          description={`${req.clientName} was not given access. You can close this tab.`}
        />
      </Frame>
    );
  }

  const canWrite = req.scopes.includes('write');
  return (
    <Frame>
      <header className="flex flex-col gap-3">
        <div className="flex size-10 items-center justify-center rounded-control border border-border bg-surface-raised">
          <Plug size={18} className="text-fg-secondary" aria-hidden="true" />
        </div>
        <h1 className="text-2xl font-semibold tracking-tight text-fg">
          Connect {req.clientName} to Resigna?
        </h1>
        <p className="type-body-sm text-fg-secondary">
          Check that the plugin shows the same code before you approve.
        </p>
      </header>
      <p
        aria-label="Sign-in code"
        className="rounded-card border border-border bg-surface px-4 py-3 text-center font-mono text-2xl tracking-[0.3em] text-fg"
      >
        {userCode}
      </p>
      <div className="flex flex-col gap-2 rounded-card border border-border bg-surface p-4">
        <p className="flex items-center gap-2 text-[13px] font-medium text-fg">
          <ShieldCheck size={16} className="text-fg-secondary" aria-hidden="true" />
          It will act as you and can:
        </p>
        <ul className="ml-6 list-disc type-body-sm text-fg-secondary">
          <li>see the projects, themes, observations, insights and artifacts you can see</li>
          <li>
            see quotes, except those from participants who withdrew consent or sensitive sources
          </li>
          {canWrite && (
            <li>
              move observations between themes, rename themes, and add draft observations for you to
              review
            </li>
          )}
        </ul>
      </div>
      <div className="flex justify-end gap-2">
        <Button
          variant="secondary"
          disabled={decide.isPending}
          onClick={() => decide.mutate(false)}
        >
          Deny
        </Button>
        <Button
          isLoading={decide.isPending && decide.variables === true}
          loadingText="Connecting…"
          disabled={decide.isPending}
          onClick={() => decide.mutate(true)}
        >
          Approve
        </Button>
      </div>
    </Frame>
  );
}
