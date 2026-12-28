'use client';

import { useState } from 'react';
import { Sparkles } from '@/shared/icons';
import { Badge } from '@/shared/components/Badge';
import { Button } from '@/shared/components/Button';
import { Field } from '@/shared/components/Field';
import { Textarea } from '@/shared/components/Input';
import { Notification } from '@/shared/components/Notification';
import { toast } from '@/shared/utils/toast';
import type { IntroAi } from '../types/findings.types';

interface IntroFieldProps {
  pageId: string;
  value: string;
  onChange: (value: string) => void;
  /** Set when an engine wrote the introduction, with the plain one it stands in for. */
  introAi: IntroAi | null;
  onIntroAi: (introAi: IntroAi) => void;
  /** Accepted insights on the page now, in order. */
  insightIds: string[];
}

/** The introduction of a findings page. Says when an engine wrote it, and offers the plain one. */
export function IntroField({
  pageId,
  value,
  onChange,
  introAi,
  onIntroAi,
  insightIds,
}: IntroFieldProps) {
  const [writing, setWriting] = useState(false);
  const written = !!introAi && value.trim() === introAi.text;
  const n = insightIds.length;

  const writeAgain = async () => {
    setWriting(true);
    try {
      const res = await fetch(`/api/findings/${pageId}/intro`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ insightIds }),
      });
      const json = (await res.json().catch(() => ({}))) as Partial<IntroAi> & { error?: string };
      if (!res.ok || !json.text || !json.by) {
        toast.error(json.error ?? 'Could not write the introduction. Please try again.');
        return;
      }
      onIntroAi({ by: json.by, text: json.text, plain: json.plain ?? '' });
      onChange(json.text);
    } catch {
      toast.error('Could not write the introduction. Please try again.');
    } finally {
      setWriting(false);
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <Field
        label="Introduction"
        optional
        helperText={
          written
            ? `Based only on the ${n === 1 ? 'insight' : `${n} insights`} below. ${introAi.plain}`
            : 'A few lines that tell a busy reader what this page is for.'
        }
      >
        <Textarea
          rows={written ? 4 : 3}
          maxLength={5000}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      </Field>
      {introAi && (
        <div className="flex flex-wrap items-center gap-2">
          {written && (
            <Badge tone="accent">
              <Sparkles size={11} aria-hidden="true" />
              Written by {introAi.by}
            </Badge>
          )}
          <Button
            size="sm"
            variant="ghost"
            isLoading={writing}
            loadingText="Writing…"
            disabled={n === 0}
            onClick={() => void writeAgain()}
          >
            {written ? 'Write again' : `Write with ${introAi.by}`}
          </Button>
          {value.trim() !== introAi.plain && (
            <Button
              size="sm"
              variant="ghost"
              disabled={writing}
              onClick={() => onChange(introAi.plain)}
            >
              Use the plain version
            </Button>
          )}
        </div>
      )}
      {written && (
        <Notification tone="info" title="Quotes are never rewritten">
          {introAi.by} writes only the introduction. Insights keep the words you accepted, and
          quotes keep the participant’s words.
        </Notification>
      )}
    </div>
  );
}
