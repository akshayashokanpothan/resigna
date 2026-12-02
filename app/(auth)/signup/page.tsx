import type { Metadata } from 'next';
import Link from 'next/link';
import { LANDING_URL } from '@/shared/constants/app.constants';
import { ROUTES } from '@/shared/constants/routes';
import { SignupForm, OAuthButtons, AuthCard } from '@/modules/auth';

export const metadata: Metadata = {
  title: 'Create an account',
};

export default function SignupPage() {
  return (
    <div className="w-full">
      <AuthCard title="Create an account" description="Sign up to get started.">
        <OAuthButtons />

        <SignupForm />
      </AuthCard>

      <div className="mt-4 text-center">
        <p className="text-sm text-fg-secondary">
          Already have an account?{' '}
          <Link
            href="/login"
            className="rounded-xs font-medium text-accent-text underline-offset-4 hover:underline focus-ring"
          >
            Sign in
          </Link>
        </p>
      </div>

      <p className="mt-4 text-center type-caption text-fg-secondary">
        By signing up, you agree to our{' '}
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
