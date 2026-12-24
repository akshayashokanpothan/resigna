import type { Metadata } from 'next';
import { releaseNotes } from '@/config/whats-new';
import { PageHero } from '../_components/blocks';
import { MarketingShell } from '../_components/MarketingShell';

export const metadata: Metadata = {
  title: 'Changelog',
  description: 'What is new in Resigna, release by release.',
};

function formatDate(iso: string): string {
  return new Date(`${iso}T12:00:00+05:30`).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  });
}

export default function ChangelogPage() {
  return (
    <MarketingShell>
      <main>
        <PageHero
          eyebrow="Changelog"
          title="What is new in Resigna."
          text="Every release that reaches everyone, newest first."
        />
        <div className="mx-auto max-w-3xl px-6 pb-28">
          <ol className="space-y-14 border-l border-border pl-8">
            {releaseNotes.map((note) => (
              <li key={note.id} className="relative">
                <span
                  aria-hidden="true"
                  className="absolute -left-[37px] top-2 size-2.5 rounded-pill bg-accent"
                />
                <time dateTime={note.date} className="font-mono text-xs text-fg-secondary">
                  {formatDate(note.date)}
                </time>
                <h2 className="mt-2 text-2xl font-semibold tracking-[-0.025em]">{note.title}</h2>
                <p className="mt-2 text-[15px] leading-7 text-fg-secondary">{note.summary}</p>
                <ul className="mt-4 space-y-2 text-sm leading-6 text-fg-secondary">
                  {note.highlights.map((h) => (
                    <li key={h} className="flex gap-2">
                      <span aria-hidden="true" className="text-accent-text">
                        →
                      </span>
                      {h}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
        </div>
      </main>
    </MarketingShell>
  );
}
