import type { ArtifactDoc, ArtifactLine, SharedArtifact } from '../types/artifacts.types';
import { CITE_KIND_LABELS, fromContent, type StoredCite } from './artifact.domain';
import { templateOf, type SectionDef } from './templates';

/**
 * Exports and share links (roadmap Phase 6d). Everything here works on an
 * artifact the page already holds, so an export shows exactly what the reader
 * sees: hidden quotes stay hidden, participants appear by code only.
 */

/** A quote line's quote, unless it is hidden or gone. */
const quoteOf = (l: ArtifactLine) =>
  l.cites.find((c) => c.kind === 'evidence' && c.id && c.label && !c.risk) ?? null;

const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim();

function citesMd(l: ArtifactLine, skip?: unknown): string {
  const shown = l.cites.filter((c) => c !== skip && c.id && c.label);
  if (shown.length === 0) return '';
  return ` _(${shown
    .map(
      (c) =>
        `${CITE_KIND_LABELS[c.kind]}: ${oneLine(c.label).replace(/\.$/, '')}${c.risk ? ' [no longer holds]' : ''}`,
    )
    .join('; ')})_`;
}

function lineMd(l: ArtifactLine, section: SectionDef): string | null {
  if (section.quotes) {
    const q = quoteOf(l);
    if (!q) return null;
    const who = q.participant ? ` — ${q.participant}` : '';
    const note = l.text ? `\n  ${oneLine(l.text)}` : '';
    return `> “${oneLine(q.label)}”${who}${note}${citesMd(l, q)}`;
  }
  if (!l.text.trim()) return null;
  return `- ${oneLine(l.text)}${citesMd(l)}`;
}

/** The artifact as Markdown: name, summary, then each section (or stage) with what every line cites. */
export function toMarkdown(doc: ArtifactDoc): string {
  const t = templateOf(doc.type);
  const out: string[] = [`# ${oneLine(doc.name)}`, '', `_${t.label}_`];
  if (doc.summary) out.push('', doc.summary.trim());
  if (doc.basedOn) out.push('', `**Based on:** ${oneLine(doc.basedOn)}`);

  if (t.stages) {
    const ids = new Set(doc.stages.map((s) => s.id));
    const columns = [
      ...doc.stages.map((s) => ({ name: s.name, has: (l: ArtifactLine) => l.stage === s.id })),
      { name: t.stages.none, has: (l: ArtifactLine) => !l.stage || !ids.has(l.stage) },
    ];
    for (const col of columns) {
      const lanes = t.sections
        .map((s) => ({
          s,
          lines: (doc.sections[s.id] ?? [])
            .filter(col.has)
            .map((l) => lineMd(l, s))
            .filter((x): x is string => !!x),
        }))
        .filter((x) => x.lines.length > 0);
      if (lanes.length === 0) continue;
      out.push('', `## ${oneLine(col.name)}`);
      for (const { s, lines } of lanes) out.push('', `### ${s.label}`, '', ...lines);
    }
  } else {
    for (const s of t.sections) {
      const lines = (doc.sections[s.id] ?? [])
        .map((l) => lineMd(l, s))
        .filter((x): x is string => !!x);
      // Quotes are kept apart by a blank line, or Markdown runs them into one block.
      const body = s.quotes ? lines.flatMap((l, n) => (n ? ['', l] : [l])) : lines;
      out.push('', `## ${s.label}`, '', ...(body.length ? body : ['_Nothing here yet._']));
    }
  }
  return `${out.join('\n').trim()}\n`;
}

/** A safe file name from the artifact's name. */
export function exportFileName(doc: Pick<ArtifactDoc, 'name'>, ext: string): string {
  const base =
    doc.name
      .normalize('NFKD')
      .replace(/[^\w\s-]/g, '')
      .trim()
      .replace(/\s+/g, '-')
      .toLowerCase()
      .slice(0, 60) || 'artifact';
  return `${base}.${ext}`;
}

/** Saves text or a data URL as a download in the browser. */
export function download(fileName: string, data: string | Blob, type = 'text/markdown') {
  const url =
    typeof data === 'string' && data.startsWith('data:')
      ? data
      : URL.createObjectURL(typeof data === 'string' ? new Blob([data], { type }) : data);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  if (!url.startsWith('data:')) setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export interface SharedPayload {
  type: string;
  title: string;
  version: number;
  updatedAt: string;
  content: Record<string, unknown>;
  citations: {
    claim_path: string;
    kind: StoredCite['kind'];
    label: string;
    participant?: string | null;
  }[];
}

/**
 * What a share link returns, as an artifact the page can show. Citations come
 * without ids; they get a placeholder so they read as present, never as
 * deleted. Quote lines whose quote was left out (consent, sensitive source)
 * are dropped, so a reader never sees that something was withheld.
 */
export function fromShared(payload: SharedPayload): SharedArtifact {
  const cites: StoredCite[] = payload.citations.map((c) => ({
    claimPath: c.claim_path,
    kind: c.kind,
    id: 'shared',
    label: c.label,
    sourceId: null,
    participant: c.participant ?? null,
  }));
  const doc = fromContent(payload.type, payload.content, cites);
  const t = templateOf(doc.type);
  for (const s of t.sections) {
    if (s.quotes) doc.sections[s.id] = (doc.sections[s.id] ?? []).filter((l) => !!quoteOf(l));
  }
  return {
    type: payload.type,
    title: payload.title,
    version: payload.version,
    updatedAt: payload.updatedAt,
    doc,
  };
}
