/** Turning an insight into a ticket for an issue tracker (Phase 9d). Pure, no network. */

export type TicketTool = 'linear' | 'jira';

export interface TicketInsight {
  statement: string;
  confidence: string | null;
  confidenceBasis: string | null;
  /** Quotes that may be shown in the ticket. */
  supports: { content: string; sourceTitle: string }[];
  /** All supporting quotes, when some of them may not be shown. */
  supportCount?: number;
  contradictCount: number;
}

export interface TicketDraft {
  title: string;
  /** Markdown body, valid for Linear; Jira gets it converted by its adapter. */
  body: string;
}

export interface TicketOptions {
  /** Link back to the insight in Resigna. */
  insightUrl: string;
  /** Quotes can name or identify a participant, so they are left out unless asked for. */
  includeQuotes: boolean;
  /** Researcher's own note for the team. */
  note?: string;
}

const TITLE_MAX = 120;
const QUOTE_MAX = 240;
const QUOTES_SHOWN = 3;

const clip = (text: string, max: number) => {
  const t = text.replace(/\s+/g, ' ').trim();
  return t.length <= max ? t : `${t.slice(0, max - 1).trimEnd()}…`;
};

/** The ticket title: the insight statement, cut at a word, with no trailing full stop. */
export function ticketTitle(statement: string): string {
  const flat = statement
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[.\s]+$/, '');
  if (flat.length <= TITLE_MAX) return flat;
  const cut = flat.slice(0, TITLE_MAX - 1);
  const at = cut.lastIndexOf(' ');
  return `${(at > 60 ? cut.slice(0, at) : cut).trimEnd()}…`;
}

export function buildTicket(insight: TicketInsight, options: TicketOptions): TicketDraft {
  const lines: string[] = [insight.statement.trim(), ''];
  const facts: string[] = [];
  if (insight.confidence) {
    facts.push(
      `**Confidence:** ${insight.confidence}${insight.confidenceBasis ? `. ${insight.confidenceBasis.trim()}` : ''}`,
    );
  }
  const n = insight.supportCount ?? insight.supports.length;
  facts.push(`**Evidence:** ${n} supporting quote${n === 1 ? '' : 's'}`);
  if (insight.contradictCount > 0) {
    facts.push(
      `**Pushes back:** ${insight.contradictCount} quote${insight.contradictCount === 1 ? '' : 's'} disagree${insight.contradictCount === 1 ? 's' : ''}`,
    );
  }
  lines.push(...facts.map((f) => `- ${f}`), '');

  if (options.note?.trim()) lines.push(options.note.trim(), '');

  if (options.includeQuotes && insight.supports.length > 0) {
    lines.push('**What people said**', '');
    const shown = insight.supports.slice(0, QUOTES_SHOWN);
    for (const q of shown) {
      lines.push(`> ${clip(q.content, QUOTE_MAX)}`, `> — ${clip(q.sourceTitle, 80)}`, '');
    }
    if (n > shown.length) lines.push(`…and ${n - shown.length} more in Resigna.`, '');
  }
  lines.push(`[Open the insight and its evidence in Resigna](${options.insightUrl})`);
  return { title: ticketTitle(insight.statement), body: lines.join('\n') };
}

/** A tracker status name grouped for a badge. Linear states carry a type; Jira has a category. */
export type TicketStage = 'todo' | 'doing' | 'done' | 'cancelled';

export function stageFromLinearType(type: string | null | undefined): TicketStage {
  switch (type) {
    case 'started':
      return 'doing';
    case 'completed':
      return 'done';
    case 'canceled':
      return 'cancelled';
    default:
      return 'todo';
  }
}

export function stageFromJiraCategory(key: string | null | undefined): TicketStage {
  if (key === 'indeterminate') return 'doing';
  if (key === 'done') return 'done';
  return 'todo';
}

export const STAGE_LABEL: Record<TicketStage, string> = {
  todo: 'To do',
  doing: 'In progress',
  done: 'Done',
  cancelled: 'Cancelled',
};
