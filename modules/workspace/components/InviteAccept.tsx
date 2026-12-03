'use client';

import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Button } from '@/shared/components/Button';
import { Skeleton } from '@/shared/components/Skeleton';
import { LogoSymbol } from '@/shared/components/Logo';
import { ROUTES } from '@/shared/constants/routes';
import { ROLE_INFO } from '../domain/roles';
import { teamErrorMessage } from '../domain/team-errors';
import { useAcceptInvite, useInvitePreview } from '../hooks/use-team';

/**
 * /invite/:token. Shows who invited you and to what, and joins on one click. Only the invited
 * email can accept: anyone else sees what to do (sign in with the right address).
 */
export function InviteAccept({ token }: { token: string }) {
  const router = useRouter();
  const preview = useInvitePreview(token);
  const accept = useAcceptInvite(token);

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
  if (data.alreadyMember || accept.isSuccess) {
    return shell(
      <>
        <div>
          <h1 className="text-lg font-semibold text-fg">You are in {data.workspaceName}</h1>
          <p className="mt-1 text-[13px] text-fg-secondary">
            {accept.isSuccess ? 'Welcome. ' : 'You already belong to this workspace. '}
            Your projects and the team’s research are waiting.
          </p>
        </div>
        <Button onClick={() => router.push(ROUTES.projects)}>Open projects</Button>
      </>,
    );
  }
  if (data.status === 'expired') {
    return shell(
      <Problem
        title="This invitation has expired"
        body={`Invitations last 7 days. Ask ${data.inviterName} to send a new one.`}
      />,
    );
  }
  if (data.status === 'revoked' || data.status === 'accepted') {
    return shell(
      <Problem
        title="This invitation was already used or cancelled"
        body={`Ask ${data.inviterName} for a new one if you still need access.`}
      />,
    );
  }

  const role = ROLE_INFO[data.role];
  return shell(
    <>
      <div>
        <h1 className="text-lg font-semibold text-fg">Join {data.workspaceName} on Resigna</h1>
        <p className="mt-1 text-[13px] text-fg-secondary">
          {data.inviterName} invited {data.email} as {data.role === 'admin' ? 'an' : 'a'}{' '}
          {role.label.toLowerCase()}. {role.description}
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
          {teamErrorMessage((accept.error as Error).message)}
        </p>
      )}
      <div className="flex items-center gap-2">
        <Button
          onClick={() => accept.mutate()}
          isLoading={accept.isPending}
          loadingText="Joining…"
          disabled={!data.emailMatches}
        >
          Join workspace
        </Button>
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
