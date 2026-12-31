import type { Metadata } from 'next';
import Link from 'next/link';
import { LANDING_URL } from '@/shared/constants/app.constants';
import { ROUTES } from '@/shared/constants/routes';
import { EmailSignIn, OAuthButtons, AuthCard } from '@/modules/auth';

export const metadata: Metadata = {
  title: 'Sign in',
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  // An expired link means the user wanted a link, so offer a new one straight away.
  const { error } = await searchParams;
  const initialMode = error === 'link_expired' ? 'magic' : 'password';

  return (
    <div className="w-full">
      <AuthCard title="Sign in" description="Welcome back. Sign in to continue.">
        <OAuthButtons />

        <EmailSignIn initialMode={initialMode} />
      </AuthCard>

      {/* TEST ONLY (Lens DQA severe-issues check): deliberate accessibility and design failures. Do not merge. */}
      <div data-testid="lens-dqa-severe-test" className="mt-4 flex flex-col gap-2">
        <p style={{ color: '#3a3f4b', backgroundColor: '#2a2e38', fontSize: 11 }}>
          Low contrast text that is hard to read.
        </p>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/favicon.ico" width={24} height={24} />
        <button type="button" style={{ width: 16, height: 16, background: '#6E5CF6' }} />
        <a href="/signup" style={{ display: 'inline-block', width: 12, height: 12 }} />
        <div id="dup-id">Duplicate id one</div>
        <div id="dup-id">Duplicate id two</div>
        <input type="text" placeholder="Unlabelled field" />
      </div>

      <div className="mt-4 text-center">
        <p className="text-sm text-fg-secondary">
          Don&apos;t have an account?{' '}
          <Link
            href="/signup"
            className="rounded-xs font-medium text-accent-text underline-offset-4 hover:underline focus-ring"
          >
            Sign up
          </Link>
        </p>
      </div>

      <p className="mt-4 text-center type-caption text-fg-secondary">
        By signing in, you agree to our{' '}
        <a
          href={new URL(ROUTES.terms, LANDING_URL).href}
          className="rounded-xs underline underline-offset-2 hover:text-fg focus-ring"
        >
          Terms of Service
        </a>{' '}
        and{' '}
        <a
          href={new URL(ROUTES.privacy, LANDING_URL).href}
          className="rounded-xs underline underline-offset-2 hover:text-fg focus-ring"
        >
          Privacy Policy
        </a>
        .
      </p>
    </div>
  );
}
