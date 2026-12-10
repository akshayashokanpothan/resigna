'use client';

import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { resetPasswordSchema, type ResetPasswordInput } from '../schemas/auth.schema';
import { getAuthService } from '../services/auth.service';
import { getAuthErrorMessage } from '../utils/auth-errors';
import { ROUTES } from '@/shared/constants/routes';
import { toast } from '@/shared/utils/toast';
import { Button } from '@/shared/components/Button';
import { Field } from '@/shared/components/Field';
import { Input } from '@/shared/components/Input';

/** Choose a new password. The reset link has already signed the person in. */
export function ResetPasswordForm() {
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ResetPasswordInput>({ resolver: zodResolver(resetPasswordSchema) });

  const onSubmit = async ({ password }: ResetPasswordInput) => {
    setIsLoading(true);
    try {
      await getAuthService().updatePassword(password);
      toast.success('Password updated. You’re signed in.');
      router.push(ROUTES.overview);
      router.refresh();
    } catch (error) {
      toast.error(
        getAuthErrorMessage(error, "We couldn't update your password. Please try again."),
        error,
      );
      setIsLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
      <Field id="new-password" label="New password" error={errors.password?.message}>
        <Input
          type="password"
          size="lg"
          autoComplete="new-password"
          autoFocus
          placeholder="At least 8 characters"
          {...register('password')}
        />
      </Field>
      <Field
        id="confirm-new-password"
        label="Confirm password"
        error={errors.confirmPassword?.message}
      >
        <Input
          type="password"
          size="lg"
          autoComplete="new-password"
          placeholder="Repeat your password"
          {...register('confirmPassword')}
        />
      </Field>
      <Button
        type="submit"
        size="lg"
        fullWidth
        isLoading={isLoading}
        loadingText="Saving…"
        className="mt-1"
      >
        Save new password
      </Button>
    </form>
  );
}
