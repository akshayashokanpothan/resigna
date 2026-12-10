import type { Metadata } from 'next';
import Link from 'next/link';
import { ROUTES } from '@/shared/constants/routes';
import { AuthCard, ForgotPasswordForm } from '@/modules/auth';

export const metadata: Metadata = {
  title: 'Reset your password',
};

export default async function ForgotPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;

  return (
    <div className="w-full">
      <AuthCard
        title="Reset your password"
        description="Enter your email and we’ll send you a link to choose a new one."
      >
        <ForgotPasswordForm linkExpired={error === 'link_expired'} />
      </AuthCard>

      <div className="mt-4 text-center">
        <Link
          href={ROUTES.login}
          className="rounded-xs text-sm font-medium text-accent-text underline-offset-4 hover:underline focus-ring"
        >
          Back to sign in
        </Link>
      </div>
    </div>
  );
}
