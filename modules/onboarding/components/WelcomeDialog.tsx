'use client';

import { useState } from 'react';
import { Button } from '@/shared/components/Button';
import { Dialog } from '@/shared/components/Dialog';
import { cn } from '@/shared/utils/cn';
import { welcomeSlides } from '../domain/welcome.domain';

interface WelcomeDialogProps {
  open: boolean;
  firstName?: string;
  /** Closed with Skip, the X, Escape, or "Look around first". */
  onClose: () => void;
  /** "Start my first project": closes the dialog and opens the create-project dialog. */
  onStart: () => void;
}

/** First-visit welcome: three short slides, then straight into Home. */
export function WelcomeDialog({ open, firstName, onClose, onStart }: WelcomeDialogProps) {
  const slides = welcomeSlides(firstName);
  const [index, setIndex] = useState(0);
  const slide = slides[index]!;
  const last = index === slides.length - 1;

  return (
    <Dialog open={open} onClose={onClose} title={slide.title} size="lg">
      <div
        aria-hidden="true"
        className="mb-4 flex h-28 items-center justify-center overflow-hidden rounded-control text-center type-heading-md text-on-accent"
        style={{
          backgroundImage:
            'linear-gradient(135deg, var(--resigna-accent-pressed), var(--resigna-accent) 70%, var(--resigna-accent-light))',
        }}
      >
        From fragments to signal
      </div>
      <p className="text-sm text-fg-secondary">{slide.lead}</p>
      <ul className="mt-3 flex flex-col gap-2.5">
        {slide.points.map((p) => (
          <li key={p.label} className="flex items-baseline gap-3 text-[13px] text-fg">
            <span
              className={cn(
                'shrink-0 type-caption font-medium text-accent-text',
                p.label.length === 1 ? 'w-4' : 'w-[72px]',
              )}
            >
              {p.label}
            </span>
            <span>{p.text}</span>
          </li>
        ))}
      </ul>

      <div className="mt-6 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <ol aria-label={`Slide ${index + 1} of ${slides.length}`} className="flex gap-1.5">
            {slides.map((s, i) => (
              <li
                key={s.id}
                aria-hidden="true"
                className={cn(
                  'size-1.5 rounded-full',
                  i === index ? 'bg-accent' : 'bg-border-strong',
                )}
              />
            ))}
          </ol>
          {!last && (
            <button
              type="button"
              onClick={onClose}
              className="text-xs text-fg-secondary hover:text-fg hover:underline focus-ring"
            >
              Skip
            </button>
          )}
        </div>
        <div className="flex gap-2">
          {last ? (
            <>
              <Button variant="secondary" onClick={onClose}>
                Look around first
              </Button>
              <Button onClick={onStart}>Start my first project</Button>
            </>
          ) : (
            <>
              {index > 0 && (
                <Button variant="ghost" onClick={() => setIndex(index - 1)}>
                  Back
                </Button>
              )}
              <Button onClick={() => setIndex(index + 1)}>Next</Button>
            </>
          )}
        </div>
      </div>
    </Dialog>
  );
}
