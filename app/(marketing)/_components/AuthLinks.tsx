'use client';

import { useSyncExternalStore, type ReactNode } from 'react';
import { APP_URL, LANDING_URL } from '@/shared/constants/app.constants';
import { ROUTES } from '@/shared/constants/routes';
import { buttonVariants } from '@/shared/components/Button';
import { SIGNED_IN_FLAG } from '@/shared/utils/signed-in-flag';
import { cn } from '@/shared/utils/cn';

const app = (path: string) => new URL(path, APP_URL).href;
const landing = (path: string) => new URL(path, LANDING_URL).href;

const subscribe = () => () => {};
const readFlag = () => document.cookie.split('; ').some((c) => c === `${SIGNED_IN_FLAG}=1`);

/** null while rendering on the server and during hydration, then true or false. */
export function useSignedIn(): boolean | null {
  return useSyncExternalStore<boolean | null>(subscribe, readFlag, () => null);
}

const light = 'bg-fg text-canvas hover:bg-fg-secondary active:bg-fg-secondary';

/** Header actions: Log in and Sign up, or Docs and "Open app" once the visitor has a session. */
export function HeaderActions() {
  const signedIn = useSignedIn();
  return (
    <div
      className={cn(
        'flex items-center gap-2 transition-opacity duration-300',
        signedIn === null && 'invisible opacity-0',
      )}
    >
      {signedIn ? (
        <>
          <a
            href={landing(ROUTES.docs)}
            className={cn(
              buttonVariants({ variant: 'ghost', size: 'sm' }),
              'hidden sm:inline-flex',
            )}
          >
            Docs
          </a>
          <a
            href={app(ROUTES.overview)}
            className={cn(buttonVariants({ size: 'sm' }), 'rounded-pill', light)}
          >
            Open app
          </a>
        </>
      ) : (
        <>
          <a href={app(ROUTES.login)} className={buttonVariants({ variant: 'ghost', size: 'sm' })}>
            Log in
          </a>
          <a
            href={app(ROUTES.signup)}
            className={cn(buttonVariants({ size: 'sm' }), 'rounded-pill')}
          >
            Sign up
          </a>
        </>
      )}
    </div>
  );
}

/** The main call to action: "Start free", or "Open Resigna" for someone already signed in. */
export function PrimaryCta({
  children = 'Start free',
  size = 'lg',
}: {
  children?: ReactNode;
  size?: 'sm' | 'lg';
}) {
  const signedIn = useSignedIn();
  return signedIn ? (
    <a href={app(ROUTES.overview)} className={cn(buttonVariants({ size }), light)}>
      Open Resigna
    </a>
  ) : (
    <a href={app(ROUTES.signup)} className={buttonVariants({ size })}>
      {children}
    </a>
  );
}
