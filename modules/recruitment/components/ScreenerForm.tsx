'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/shared/components/Button';
import { Checkbox, Radio, RadioGroup } from '@/shared/components/Choice';
import { Field } from '@/shared/components/Field';
import { Input, Textarea } from '@/shared/components/Input';
import type { PublicScreener } from '../types/recruitment.types';

type Load = { state: 'loading' } | { state: 'closed' } | { state: 'ready'; form: PublicScreener };

/** The public application form (/r/<token>). Shown to anyone with the link. */
export function ScreenerForm({ token }: { token: string }) {
  const [load, setLoad] = useState<Load>({ state: 'loading' });
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [consent, setConsent] = useState(false);
  const [website, setWebsite] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    let live = true;
    fetch(`/api/public/screeners/${token}`)
      .then(async (res) => {
        if (!live) return;
        setLoad(
          res.ok
            ? { state: 'ready', form: (await res.json()) as PublicScreener }
            : { state: 'closed' },
        );
      })
      .catch(() => live && setLoad({ state: 'closed' }));
    return () => {
      live = false;
    };
  }, [token]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setSending(true);
    setError(null);
    try {
      const res = await fetch(`/api/public/screeners/${token}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, answers, consent, website }),
      });
      if (res.ok) setSent(true);
      else
        setError(
          ((await res.json().catch(() => ({}))) as { error?: string }).error ??
            'Something went wrong.',
        );
    } catch {
      setError('Could not send your application. Check your connection and try again.');
    } finally {
      setSending(false);
    }
  }

  if (load.state === 'loading') return <p className="text-fg-secondary">Loading…</p>;
  if (load.state === 'closed') {
    return (
      <div className="flex flex-col gap-2">
        <h1 className="type-heading-lg">This form is closed</h1>
        <p className="text-fg-secondary">
          It is not taking applications right now. Thank you for your interest.
        </p>
      </div>
    );
  }
  if (sent) {
    return (
      <div className="flex flex-col gap-2" role="status">
        <h1 className="type-heading-lg">Thank you</h1>
        <p className="text-fg-secondary">
          Your application is in. If it is a good fit, the research team will email you.
        </p>
      </div>
    );
  }

  const { form } = load;
  return (
    <form onSubmit={submit} className="flex flex-col gap-5" noValidate>
      <div className="flex flex-col gap-2">
        <h1 className="type-heading-lg">Take part in research</h1>
        {form.intro && <p className="whitespace-pre-line text-fg-secondary">{form.intro}</p>}
      </div>
      <Field id="apply-name" label="Your name">
        <Input autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field id="apply-email" label="Email">
        <Input
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </Field>
      {form.questions.map((q) =>
        q.type === 'choice' ? (
          <RadioGroup key={q.id} legend={q.text}>
            {q.options.map((option) => (
              <Radio
                key={option}
                name={`q-${q.id}`}
                label={option}
                value={option}
                checked={answers[q.id] === option}
                onChange={() => setAnswers((a) => ({ ...a, [q.id]: option }))}
              />
            ))}
          </RadioGroup>
        ) : (
          <Field key={q.id} id={`q-${q.id}`} label={q.text}>
            <Textarea
              rows={3}
              value={answers[q.id] ?? ''}
              onChange={(e) => setAnswers((a) => ({ ...a, [q.id]: e.target.value }))}
            />
          </Field>
        ),
      )}
      {/* Hidden from people; bots tend to fill it in. */}
      <div aria-hidden="true" className="absolute -left-[9999px]">
        <input
          tabIndex={-1}
          autoComplete="off"
          value={website}
          onChange={(e) => setWebsite(e.target.value)}
        />
      </div>
      <Checkbox
        checked={consent}
        onChange={(e) => setConsent(e.target.checked)}
        label={form.consentText || 'I agree to be contacted about this study.'}
      />
      {error && (
        <p role="alert" className="type-caption text-danger-text">
          {error}
        </p>
      )}
      <div>
        <Button type="submit" isLoading={sending}>
          Apply to take part
        </Button>
      </div>
    </form>
  );
}
