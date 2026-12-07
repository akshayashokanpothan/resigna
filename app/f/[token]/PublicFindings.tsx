'use client';

import { useState } from 'react';
import { createBrowserSupabaseClient } from '@/lib/supabase/client';
import { Button } from '@/shared/components/Button';
import { Field } from '@/shared/components/Field';
import { Input } from '@/shared/components/Input';
import { Logo } from '@/shared/components/Logo';
import { FindingsGone, FindingsPageView, type PublicResult } from '@/modules/findings/shared';

const MESSAGES: Record<string, string> = {
  wrong_passcode: 'That passcode is not right. Check it and try again.',
  locked: 'Too many tries. Wait a few minutes and try again.',
};

/** A public Findings page: asks for the passcode first when the link has one. */
export function PublicFindings({ token, initial }: { token: string; initial: PublicResult }) {
  const [result, setResult] = useState<PublicResult | 'gone'>(initial);
  const [passcode, setPasscode] = useState('');
  const [busy, setBusy] = useState(false);

  if (result === 'gone') return <FindingsGone />;
  if (result.status === 'ok') {
    return (
      <FindingsPageView
        page={result.page}
        standalone
        onExpand={(blockId) => {
          // Counts only: which block was opened. Nothing about the reader.
          void createBrowserSupabaseClient().rpc('findings_record_expand', {
            p_token: token,
            p_block_id: blockId,
          });
        }}
      />
    );
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch('/api/findings/open', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, passcode }),
      });
      if (!res.ok) {
        setResult('gone');
        return;
      }
      setResult((await res.json()) as PublicResult);
      setPasscode('');
    } catch {
      setResult({ status: 'wrong_passcode' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-canvas px-5">
      <Logo height={20} />
      <form onSubmit={submit} className="flex w-full max-w-sm flex-col gap-3">
        <h1 className="type-heading-md text-fg">This page needs a passcode</h1>
        <p className="type-body-sm text-fg-secondary">
          Whoever shared it with you can tell you the passcode.
        </p>
        <Field label="Passcode" error={MESSAGES[result.status]}>
          <Input
            type="password"
            autoComplete="off"
            autoFocus
            value={passcode}
            onChange={(e) => setPasscode(e.target.value)}
          />
        </Field>
        <Button type="submit" isLoading={busy} loadingText="Opening…" disabled={!passcode}>
          Open page
        </Button>
      </form>
    </div>
  );
}
