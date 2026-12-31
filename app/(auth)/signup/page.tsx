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

      {/* TEST ONLY (Lens DQA third check): mixed accessibility and design-system slips. Do not merge. */}
      <div
        data-testid="lens-dqa-signup-test"
        className="mt-4 flex flex-col gap-[9px] rounded-[6px] border border-[#ff5ca8] bg-[#14171f] p-[15px]"
      >
        <h4 style={{ fontSize: 13, color: '#9a6bff' }}>Skipped heading level</h4>
        <p style={{ color: '#555b69', fontSize: 12 }}>Grey caption with weak contrast on a dark card.</p>
        <a href="#" style={{ color: '#6E5CF6' }}>
          Click here
        </a>
        <button type="button" style={{ height: 20, padding: '0 6px', fontSize: 10 }}>
          Tiny
        </button>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/favicon.ico" alt="" width={20} height={20} style={{ marginLeft: 13 }} />
        <select>
          <option>Unlabelled select</option>
        </select>
      </div>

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
