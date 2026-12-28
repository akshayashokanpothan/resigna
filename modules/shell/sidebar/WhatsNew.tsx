'use client';

import { useLayoutEffect, useState } from 'react';
import { X } from '@/shared/icons';
import { latestRelease, releaseNotes } from '@/config/whats-new';
import { Dialog } from '@/shared/components/Dialog';
import { formatDate } from '@/shared/utils/format';
import { useWhatsNewStore } from '@/stores/whats-new.store';
import { cn } from '@/shared/utils/cn';

/**
 * "What's new" card at the bottom of the sidebar (Linear pattern). It shows the latest
 * release until dismissed; opening it shows every recent release.
 */
export function WhatsNewCard() {
  const { seenId, markSeen } = useWhatsNewStore();
  const [restored, setRestored] = useState(false);
  const [open, setOpen] = useState(false);

  useLayoutEffect(() => {
    void Promise.resolve(useWhatsNewStore.persist.rehydrate()).then(() => setRestored(true));
  }, []);

  const release = latestRelease;
  if (!release) return null;
  const visible = restored && seenId !== release.id;

  return (
    <>
      {visible && (
        <div className="group relative mb-2 rounded-card border border-border bg-surface">
          <button
            type="button"
            onClick={() => setOpen(true)}
            className={cn(
              'flex w-full flex-col gap-0.5 rounded-card p-3 pr-7 text-left focus-ring',
              'transition-colors duration-fast ease-standard hover:bg-layer-hover',
            )}
          >
            <span className="text-xs text-fg-secondary">What&apos;s new</span>
            <span className="text-[13px] font-medium leading-snug text-fg">{release.title}</span>
          </button>
          <button
            type="button"
            aria-label="Dismiss what's new"
            onClick={() => markSeen(release.id)}
            className={cn(
              'absolute right-1.5 top-1.5 flex size-5 items-center justify-center rounded-xs text-fg-secondary focus-ring',
              'opacity-0 transition-opacity duration-fast group-hover:opacity-100 focus-visible:opacity-100',
              'hover:bg-layer-selected hover:text-fg',
            )}
          >
            <X size={12} aria-hidden="true" />
          </button>
        </div>
      )}

      <Dialog
        open={open}
        onClose={() => {
          setOpen(false);
          markSeen(release.id);
        }}
        title="What's new in Resigna"
        description="The latest changes, newest first."
        size="lg"
      >
        <ol className="flex max-h-[60vh] flex-col gap-5 overflow-y-auto">
          {releaseNotes.map((note) => (
            <li key={note.id} className="flex flex-col gap-1.5">
              <p className="font-mono text-2xs uppercase tracking-wide text-fg-secondary">
                {formatDate(note.date)}
              </p>
              <h3 className="type-heading-sm text-fg">{note.title}</h3>
              <p className="type-body-sm text-fg-secondary">{note.summary}</p>
              <ul className="ml-4 list-disc type-body-sm text-fg">
                {note.highlights.map((h) => (
                  <li key={h}>{h}</li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      </Dialog>
    </>
  );
}
