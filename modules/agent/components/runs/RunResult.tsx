import { Check, Newspaper, Pencil, TriangleAlert } from 'lucide-react';
import { Badge } from '@/shared/components/Badge';
import { Card } from '@/shared/components/Card';
import { CHECK_LABELS, plural } from '../../domain/run.domain';
import type { RunDetail, SelfCheck } from '../../types/run.types';

const RESULT: Record<SelfCheck['result'], { icon: typeof Check; className: string; word: string }> =
  {
    ok: { icon: Check, className: 'text-success-text', word: 'Fine' },
    fixed: { icon: Pencil, className: 'text-warning-text', word: 'Fixed' },
    attention: { icon: TriangleAlert, className: 'text-danger-text', word: 'Look at this' },
  };

/** What a finished run leaves behind. */
export function RunResult({ run }: { run: RunDetail }) {
  const { page, checks = [] } = run.summary;
  const attention = checks.some((c) => c.result === 'attention');
  if (!page || !run.findingsPageId) {
    return (
      <div>
        <h2 className="type-heading-sm text-fg">
          {page ? 'The findings page was deleted' : 'This run made no findings page'}
        </h2>
        <p className="max-w-2xl text-sm text-fg-secondary">
          {page
            ? 'The insights you accepted are still in the project.'
            : 'No accepted insight rests on this study yet. What you kept is in the project, and you can run it again after more interviews.'}
        </p>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-5">
      <div>
        <h2 className="type-heading-sm text-fg">
          {attention
            ? 'Your findings page is ready, with something to look at'
            : 'Your findings page is ready to read'}
        </h2>
        <p className="max-w-2xl text-sm text-fg-secondary">
          It holds {plural(page.insights, 'insight')} you accepted, from{' '}
          {plural(page.interviews, 'interview')}. It is a draft: only a person can publish it.
        </p>
      </div>
      <Card padding="sm" className="max-w-md">
        <Newspaper size={16} className="mb-2 text-accent-text" aria-hidden="true" />
        <p className="text-sm font-medium text-fg">{page.title}</p>
        <p className="mt-0.5 mb-3 text-xs text-fg-secondary">
          Findings page · {plural(page.insights, 'insight')} · {plural(page.quotes, 'quote')}
        </p>
        <Badge>Draft</Badge>
      </Card>
      {checks.length > 0 && (
        <section aria-label="R-Agent checked its own work">
          <h2 className="mb-2 text-xs font-medium text-fg-secondary">
            R-Agent checked its own work
          </h2>
          <ul className="divide-y divide-border rounded-card border border-border">
            {checks.map((c) => {
              const { icon: Icon, className, word } = RESULT[c.result];
              return (
                <li
                  key={c.id}
                  className="flex flex-wrap items-center gap-x-3 gap-y-0.5 px-3.5 py-2.5 text-[13px]"
                >
                  <Icon size={15} className={className} aria-hidden="true" />
                  <span className="sr-only">{word}:</span>
                  <span className="text-fg">{CHECK_LABELS[c.id]}</span>
                  <span className="ml-auto text-xs text-fg-secondary">{c.detail}</span>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
