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
