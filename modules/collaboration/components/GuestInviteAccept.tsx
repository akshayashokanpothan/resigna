'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Button } from '@/shared/components/Button';
import { LogoSymbol } from '@/shared/components/Logo';
import { Skeleton } from '@/shared/components/Skeleton';
import { ROUTES } from '@/shared/constants/routes';
import { collaborationErrorMessage } from '../domain/collaboration-errors';
import { useAcceptGuestInvite, useGuestInvitePreview } from '../hooks/use-collaboration';

/** /guest-invite/:token. Says what is shared and for how long, and opens the project on one click. */
export function GuestInviteAccept({ token }: { token: string }) {
  const router = useRouter();
  const preview = useGuestInvitePreview(token);
  const accept = useAcceptGuestInvite(token);

  const shell = (children: React.ReactNode) => (
    <main className="flex min-h-screen items-center justify-center bg-canvas p-4">
      <div className="flex w-full max-w-sm flex-col gap-5 rounded-card border border-border bg-surface p-6">
        <LogoSymbol size={28} title="" />
        {children}
      </div>
    </main>
  );

  if (preview.isLoading) {
    return shell(
      <div role="status" className="flex flex-col gap-3">
        <span className="sr-only">Loading the invitation</span>
        <Skeleton className="h-6 w-3/4" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-8 w-32" />
      </div>,
    );
  }
  const data = preview.data;
  if (preview.isError || !data) {
    return shell(
      <Problem
        title="This invitation link doesn’t work"
        body="It may have been mistyped, or replaced by a newer one. Ask for a new invitation."
      />,
    );
  }
  if (data.status === 'expired') {
    return shell(
      <Problem
        title="This invitation has expired"
        body={`Ask ${data.inviterName} to send a new one.`}
      />,
    );
  }
  if (data.status === 'revoked' || (data.status === 'accepted' && !accept.isSuccess)) {
    return shell(
      <Problem
        title="This invitation was already used or cancelled"
        body={`Ask ${data.inviterName} for a new one if you still need access.`}
      />,
    );
  }

  const period = data.accessDays
    ? `Your access lasts ${data.accessDays} days from today.`
    : data.accessUntil
      ? `Your access ends on ${new Date(data.accessUntil).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}.`
      : 'Your access has no end date.';

  return shell(
    <>
      <div>
        <h1 className="text-lg font-semibold text-fg">Open “{data.projectName}”</h1>
        <p className="mt-1 text-[13px] text-fg-secondary">
          {data.inviterName} shared this project from {data.workspaceName} with {data.email} as{' '}
          {data.role === 'editor' ? 'an editor' : 'a viewer'}. You will see only this project, not
          the rest of the workspace. {period}
        </p>
      </div>
      {!data.emailMatches && (
        <p
          role="alert"
          className="rounded-control bg-warning-subtle px-3 py-2 text-[13px] text-warning-text"
        >
          You are signed in with a different email. Sign out and sign in as {data.email} to accept.
        </p>
      )}
      {accept.isError && (
        <p role="alert" className="text-[13px] text-danger-text">
          {collaborationErrorMessage((accept.error as Error).message)}
        </p>
      )}
      <div className="flex items-center gap-2">
        {accept.isSuccess ? (
          <Button onClick={() => router.push(ROUTES.project(accept.data))}>Open the project</Button>
        ) : (
          <Button
            onClick={() => accept.mutate()}
            isLoading={accept.isPending}
            loadingText="Opening…"
            disabled={!data.emailMatches}
          >
            Accept and open
          </Button>
        )}
        <Link
          href={ROUTES.projects}
          className="text-[13px] text-fg-secondary hover:text-fg focus-ring"
        >
          Not now
        </Link>
      </div>
    </>,
  );
}

function Problem({ title, body }: { title: string; body: string }) {
  return (
    <>
      <div>
        <h1 className="text-lg font-semibold text-fg">{title}</h1>
        <p className="mt-1 text-[13px] text-fg-secondary">{body}</p>
      </div>
      <Link
        href={ROUTES.projects}
        className="text-[13px] font-medium text-accent-text hover:underline focus-ring"
      >
        Go to your projects
      </Link>
    </>
  );
}
