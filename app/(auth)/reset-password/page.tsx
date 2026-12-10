import type { Metadata } from 'next';
import { AuthCard, ResetPasswordForm } from '@/modules/auth';

export const metadata: Metadata = {
  title: 'Choose a new password',
};

export default function ResetPasswordPage() {
  return (
    <div className="w-full">
      <AuthCard
        title="Choose a new password"
        description="Pick a password you haven’t used here before."
      >
        <ResetPasswordForm />
      </AuthCard>
    </div>
  );
}
