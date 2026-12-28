'use client';

import Link from 'next/link';
import { Copy, ExternalLink, Link2 } from '@/shared/icons';
import { EvidenceUsageList, formatMs, useSourceEvidence } from '@/modules/knowledge';
import { Badge } from '@/shared/components/Badge';
import { Button, buttonVariants } from '@/shared/components/Button';
import { Skeleton } from '@/shared/components/Skeleton';
import { toast } from '@/shared/utils/toast';
import { KIND_LABELS, quoteContext, type ResultItem } from '../domain/library.domain';
import { useSource } from '../hooks/use-research';
import { Highlight } from './Highlight';

const OPEN_LABEL: Record<ResultItem['kind'], string> = {
  insight: 'Open insight',
  theme: 'Open theme',
  quote: 'Open in source',
  source: 'Open source',
  study: 'Open study',
  project: 'Open project',
};

/** Splits the text before a quote into earlier lines and the start of the quote's own line. */
function beforeLines(text: string) {
  const i = text.lastIndexOf('\n');
  return i < 0 ? { rest: '', turn: text } : { rest: text.slice(0, i + 1), turn: text.slice(i + 1) };
}

/** Splits the text after a quote into the end of the quote's own line and later lines. */
function afterLines(text: string) {
  const i = text.indexOf('\n');
  return i < 0 ? { turn: text, rest: '' } : { turn: text.slice(0, i), rest: text.slice(i + 1) };
}

async function copy(text: string, what: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(`${what} copied`);
  } catch (error) {
    toast.error(`Could not copy the ${what.toLowerCase()}`, error);
  }
}

/** The quote inside its transcript, with tags and where it is used. */
function QuoteDetail({ item, term }: { item: ResultItem; term: string }) {
  const source = useSource(item.projectId, item.sourceId ?? undefined);
  const evidence = useSourceEvidence(item.projectId, item.sourceId ?? '');
  const e = evidence.data?.find((x) => x.id === item.id);
  const context =
    source.data && e
      ? quoteContext(source.data.contentText, e.content, e.startOffset, e.endOffset)
      : null;

  return (
    <>
      {e && e.tags.length > 0 && (
        <ul role="list" aria-label="Tags" className="flex flex-wrap gap-1.5">
          {e.tags.map((t) => (
            <li key={t.id}>
              <Badge tone="accent">{t.name}</Badge>
            </li>
          ))}
        </ul>
      )}
      <section aria-labelledby="preview-context" className="flex flex-col gap-2">
        <h3 id="preview-context" className="text-xs text-fg-secondary">
          In context · {source.data?.title ?? 'source'}
          {e?.startMs != null && ` · ${formatMs(e.startMs)}`}
        </h3>
        {source.isLoading || evidence.isLoading ? (
          <div className="flex flex-col gap-2" role="status">
            <span className="sr-only">Loading the transcript</span>
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-4 w-4/5" />
          </div>
        ) : context ? (
          <div className="whitespace-pre-line text-[13px] leading-6 text-fg-secondary">
            {context.cutBefore && '… '}
            {beforeLines(context.before).rest}
            {/* The whole transcript turn that holds the quote, the quote itself marked. */}
            <span className="my-1 block rounded-sm border-l-2 border-accent bg-accent-subtle px-3 py-2">
              {beforeLines(context.before).turn}
              <mark className="rounded-xs bg-transparent font-medium text-fg">
                <Highlight text={context.quote} term={term} />
              </mark>
              {afterLines(context.after).turn}
            </span>
            {afterLines(context.after).rest}
            {context.cutAfter && ' …'}
          </div>
        ) : (
          <p className="text-[13px] text-fg-secondary">
            The text around this quote isn’t available. Open the source to read it.
          </p>
        )}
      </section>
    </>
  );
}

/**
 * The right-hand pane of the results view (option C): the selected result in
 * full, quotes in their transcript context, with Open, Copy and where it's used.
 */
export function ResultPreview({ item, term }: { item: ResultItem | null; term: string }) {
  if (!item)
    return <p className="p-5 text-[13px] text-fg-secondary">Select a result to see it here.</p>;

  const isQuote = item.kind === 'quote';
  const copyText = isQuote
    ? `“${item.title}”${item.participant ? ` (${item.participant})` : ''}`
    : item.title;

  return (
    <article aria-labelledby="preview-title" className="flex flex-col gap-4 p-5">
      <header className="flex flex-col gap-2">
        <p className="text-xs text-fg-secondary">
          {[
            KIND_LABELS[item.kind].one,
            item.participant,
            item.kind !== 'project' && item.projectName,
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
        <h2 id="preview-title" className="text-base font-medium leading-6 text-fg">
          {isQuote ? (
            <>
              “<Highlight text={item.title} term={term} />”
            </>
          ) : (
            <Highlight text={item.title} term={term} />
          )}
        </h2>
        {item.status && item.kind !== 'quote' && (
          <div className="flex flex-wrap gap-1.5">
            <Badge tone={item.status === 'accepted' ? 'success' : 'neutral'} dot>
              {item.status === 'accepted' ? 'Accepted' : 'Draft'}
            </Badge>
          </div>
        )}
      </header>

      {item.snippet && (
        <p className="whitespace-pre-line text-[13px] leading-6 text-fg-secondary">
          <Highlight text={item.snippet} term={term} />
        </p>
      )}
      {!isQuote && item.meta && <p className="text-xs text-fg-secondary">{item.meta}</p>}

      {isQuote && <QuoteDetail key={item.id} item={item} term={term} />}

      <div className="flex flex-wrap gap-2">
        <Link href={item.href} className={buttonVariants({ variant: 'primary', size: 'sm' })}>
          <ExternalLink aria-hidden="true" />
          {OPEN_LABEL[item.kind]}
        </Link>
        <Button
          variant="secondary"
          size="sm"
          leadingIcon={Copy}
          onClick={() => void copy(copyText, isQuote ? 'Quote' : 'Text')}
        >
          Copy
        </Button>
        <Button
          variant="ghost"
          size="sm"
          leadingIcon={Link2}
          onClick={() => void copy(new URL(item.href, window.location.origin).toString(), 'Link')}
        >
          Copy link
        </Button>
      </div>

      {isQuote && (
        <section
          aria-labelledby="preview-used-in"
          className="flex flex-col gap-2 border-t border-border pt-4"
        >
          <h3 id="preview-used-in" className="text-xs text-fg-secondary">
            Used in
          </h3>
          <EvidenceUsageList projectId={item.projectId} evidenceId={item.id} />
        </section>
      )}
    </article>
  );
}
