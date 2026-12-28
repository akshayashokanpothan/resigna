import { ExternalLink } from '@/shared/icons';
import { Card } from '@/shared/components/Card';
import type { TicketText } from '../../types/run.types';

const bold = (text: string) =>
  text.split(/\*\*(.+?)\*\*/g).map((part, i) =>
    i % 2 ? (
      <strong key={i} className="font-medium text-fg">
        {part}
      </strong>
    ) : (
      part
    ),
  );

/** One paragraph of the ticket builder's Markdown: a list, a quotation, the link or plain text. */
function Part({ text }: { text: string }) {
  const lines = text.split('\n');
  if (lines.every((l) => l.startsWith('- '))) {
    return (
      <ul className="list-disc pl-4 text-fg-secondary">
        {lines.map((l) => (
          <li key={l}>{bold(l.slice(2))}</li>
        ))}
      </ul>
    );
  }
  if (lines.every((l) => l.startsWith('> '))) {
    return (
      <blockquote className="border-l-2 border-border-strong pl-3 text-fg-secondary">
        {lines.map((l) => (
          <p key={l}>{l.slice(2)}</p>
        ))}
      </blockquote>
    );
  }
  const link = /^\[(.+)\]\((.+)\)$/.exec(text);
  if (link) {
    return (
      <a
        href={link[2]}
        target="_blank"
        rel="noreferrer"
        className="inline-flex items-center gap-1.5 text-accent-text hover:underline focus-ring"
      >
        {link[1]}
        <ExternalLink size={12} className="shrink-0" aria-hidden="true" />
      </a>
    );
  }
  return <p className="text-fg">{bold(text)}</p>;
}

/** The ticket as Linear will show it: title and full text, nothing left out. */
export function TicketPreview({ ticket }: { ticket: TicketText }) {
  return (
    <Card
      layer="raised"
      padding="sm"
      className="flex flex-col gap-3 text-[13px] leading-5 break-words"
    >
      <p className="text-sm font-medium text-fg">{ticket.title}</p>
      {ticket.body
        .split(/\n{2,}/)
        .map((p) => p.trim())
        .filter(Boolean)
        .map((p, i) => (
          <Part key={i} text={p} />
        ))}
    </Card>
  );
}
