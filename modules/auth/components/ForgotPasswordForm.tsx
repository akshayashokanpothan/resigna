'use client';

import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useState } from 'react';
import { MailCheck } from '@/shared/icons';
import { forgotPasswordSchema, type ForgotPasswordInput } from '../schemas/auth.schema';
import { getAuthService } from '../services/auth.service';
import { getAuthErrorMessage } from '../utils/auth-errors';
import { toast } from '@/shared/utils/toast';
import { Button } from '@/shared/components/Button';
import { Field } from '@/shared/components/Field';
import { Input } from '@/shared/components/Input';

/** Supabase allows one email per address every 60 seconds. */
const RESEND_COOLDOWN_SECONDS = 60;

interface ForgotPasswordFormProps {
  /** The user opened a reset link that had expired or was already used. */
  linkExpired?: boolean;
}

/**
 * Ask for a password reset email. The confirmation never says whether the address has an
 * account, so the form can't be used to find out who is registered.
 */
export function ForgotPasswordForm({ linkExpired = false }: ForgotPasswordFormProps) {
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ForgotPasswordInput>({ resolver: zodResolver(forgotPasswordSchema) });

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  useEffect(() => {
    if (linkExpired) {
      toast.error(
        'That reset link has expired or was already used. Enter your email to get a new one.',
      );
    }
  }, [linkExpired]);

  const send = async (email: string) => {
    setIsSending(true);
    try {
      await getAuthService().sendPasswordReset(email);
      setSentTo(email);
      setCooldown(RESEND_COOLDOWN_SECONDS);
    } catch (error) {
      toast.error(
        getAuthErrorMessage(error, "We couldn't send the email. Please try again."),
        error,
      );
    } finally {
      setIsSending(false);
    }
  };

  if (sentTo) {
    return (
      <div className="flex flex-col gap-4">
        <div role="status" className="flex flex-col items-center gap-3 py-2 text-center">
          <div className="flex size-12 items-center justify-center rounded-card border border-accent-border bg-accent-subtle text-accent-text">
            <MailCheck size={22} aria-hidden="true" />
          </div>
          <div>
            <h3 className="type-heading-sm text-fg">Check your email</h3>
            <p className="mt-1 type-body text-fg-secondary">
              If there is an account for <span className="font-medium text-fg">{sentTo}</span>, we
              sent a link to reset the password. It works once and expires in 1 hour.
            </p>
          </div>
        </div>
        <div className="flex items-center justify-between gap-2">
          <Button variant="ghost" size="sm" onClick={() => setSentTo(null)}>
            Use a different email
          </Button>
          <Button
            variant="ghost"
            size="sm"
            disabled={cooldown > 0 || isSending}
            onClick={() => void send(sentTo)}
          >
            {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend email'}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit(({ email }) => send(email))}
      className="flex flex-col gap-4"
      noValidate
    >
      <Field id="forgot-email" label="Email" error={errors.email?.message}>
        <Input
          type="email"
          size="lg"
          autoComplete="email"
          autoFocus
          placeholder="you@company.com"
          {...register('email')}
        />
      </Field>
      <Button
        type="submit"
        size="lg"
        fullWidth
        isLoading={isSending}
        loadingText="Sending…"
        className="mt-1"
      >
        Email me a reset link
      </Button>
    </form>
  );
}
