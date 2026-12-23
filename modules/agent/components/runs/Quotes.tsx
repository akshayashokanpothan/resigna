import Link from 'next/link';
import { ROUTES } from '@/shared/constants/routes';
import type { ReviewQuote } from '../../types/run.types';

/** Quotes behind something to review, each linked to where it was said. */
export function Quotes({
  quotes,
  projectId,
  title,
}: {
  quotes: ReviewQuote[];
  projectId: string;
  title?: string;
}) {
  if (quotes.length === 0) return null;
  return (
    <div className="flex flex-col gap-2">
      {title && <p className="text-xs font-medium text-fg-secondary">{title}</p>}
      <ul className="flex flex-col gap-2">
        {quotes.map((q) => (
          <li key={q.id} className="text-[13px] text-fg">
            “{q.text}”{' '}
            <Link
              href={ROUTES.source(projectId, q.sourceId, q.id)}
              target="_blank"
              className="text-xs text-fg-secondary underline-offset-2 hover:text-fg hover:underline focus-ring"
            >
              {q.participant ? `${q.participant}, ` : ''}
              {q.source}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
