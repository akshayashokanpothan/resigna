/**
 * Figma design files (Phase 7f): a persona, journey map or other artifact
 * placed as frames. This file is pure: it turns the API's artifact into what
 * the main thread draws, so it can be tested without Figma.
 */
import { templateOf } from '../../../modules/artifacts/domain/templates';

/** GET /projects/:id/artifacts (one row). */
export interface ArtifactSummary {
  id: string;
  type: string;
  title: string;
  status: string;
  updatedAt: string;
}

/** GET /projects/:id/artifacts/:artifactId. */
export interface ArtifactDetail {
  id: string;
  type: string;
  title: string;
  status: string;
  version: number | null;
  content: {
    kind?: string;
    name?: string;
    summary?: string;
    basedOn?: string;
    stages?: { id: string; name: string }[];
    sections?: Record<string, { id: string; text: string; stage?: string }[]>;
  } | null;
  citations: {
    claimPath: string;
    insightId: string | null;
    themeId: string | null;
    observationId: string | null;
    quoteId: string | null;
    opportunityId: string | null;
  }[];
  quotes?: { id: string; content: string; participant: string | null; sourceId: string }[];
}

/** The kinds the plugin can place (the app's templates). */
export const PLACEABLE = ['persona', 'journey_map', 'report', 'summary', 'opportunity_map'];

export interface DesignLine {
  text: string;
  /** For a quote line: the quote's words and who said it. */
  quote: { text: string; by: string | null } | null;
  /** "2 insights · 1 quote", or null when the line cites nothing. */
  evidence: string | null;
  /** Opens the evidence in Resigna. */
  url: string;
}

export interface DesignSection {
  id: string;
  label: string;
  /** Stack layout: the lines. */
  lines: DesignLine[];
  /** Columns layout: the lines in each column, in `columns` order. */
  cells: DesignLine[][];
}

export interface DesignModel {
  artifactId: string;
  projectId: string;
  version: number;
  kindLabel: string;
  title: string;
  summary: string;
  basedOn: string;
  url: string;
  layout: 'stack' | 'columns';
  /** Columns layout: the column names (stages or themes). */
  columns: string[];
  sections: DesignSection[];
}

/** What a placed frame remembers (plugin data on the frame). */
export interface PlacedTag {
  serverId: string;
  projectId: string;
  artifactId: string;
  version: number;
  /** modelHash of what was drawn, so any visible change (even a withdrawn quote) redraws it. */
  hash?: string;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function evidenceLabel(counts: { insights: number; quotes: number; other: number }) {
  const parts: string[] = [];
  if (counts.insights) parts.push(plural(counts.insights, 'insight', 'insights'));
  if (counts.quotes) parts.push(plural(counts.quotes, 'quote', 'quotes'));
  if (counts.other) parts.push(plural(counts.other, 'other link', 'other links'));
  return parts.length ? parts.join(' · ') : null;
}

/** Turns an artifact from the API into frames to draw. */
export function designModel(
  artifact: ArtifactDetail,
  projectId: string,
  serverUrl: string,
): DesignModel {
  const base = serverUrl.replace(/\/$/, '');
  const template = templateOf(artifact.content?.kind ?? artifact.type);
  const url = `${base}/projects/${projectId}/artifacts/${artifact.id}`;
  const content = artifact.content ?? {};
  const quotes = new Map((artifact.quotes ?? []).map((q) => [q.id, q]));

  const byPath = new Map<string, ArtifactDetail['citations']>();
  for (const c of artifact.citations) {
    const list = byPath.get(c.claimPath) ?? [];
    list.push(c);
    byPath.set(c.claimPath, list);
  }

  const columnsLayout = template.layout === 'journey';
  const stages = content.stages ?? [];
  const columnIds = columnsLayout ? [...stages.map((s) => s.id), ''] : [];
  const sections: DesignSection[] = [];

  for (const def of template.sections) {
    const raw = content.sections?.[def.id] ?? [];
    const lines: { line: DesignLine; stage: string }[] = [];
    raw.forEach((item, index) => {
      const cites = byPath.get(`/sections/${def.id}/${index}`) ?? [];
      const counts = { insights: 0, quotes: 0, other: 0 };
      for (const c of cites) {
        if (c.insightId) counts.insights++;
        else if (c.quoteId) counts.quotes++;
        else counts.other++;
      }
      let quote: DesignLine['quote'] = null;
      let lineUrl = url;
      if (def.quotes) {
        const cited = cites
          .map((c) => (c.quoteId ? quotes.get(c.quoteId) : undefined))
          .find(Boolean);
        // A quote Resigna won't share (consent withdrawn, sensitive source) is left out.
        if (!cited) return;
        quote = { text: cited.content, by: cited.participant };
        lineUrl = `${base}/projects/${projectId}/sources/${cited.sourceId}?evidence=${cited.id}`;
      }
      const text = item.text.trim();
      if (!text && !quote) return;
      lines.push({
        line: { text, quote, evidence: def.quotes ? null : evidenceLabel(counts), url: lineUrl },
        stage: item.stage && columnIds.includes(item.stage) ? item.stage : '',
      });
    });
    if (lines.length === 0) continue;
    sections.push({
      id: def.id,
      label: def.label,
      lines: lines.map((l) => l.line),
      cells: columnsLayout
        ? columnIds.map((id) => lines.filter((l) => l.stage === id).map((l) => l.line))
        : [],
    });
  }

  // The "not in a column" column only shows when a line is in it.
  let columns = columnsLayout ? stages.map((s) => s.name || 'Untitled') : [];
  if (columnsLayout) {
    const loose = sections.some((s) => (s.cells[s.cells.length - 1] ?? []).length > 0);
    if (loose || columns.length === 0) columns = [...columns, template.stages?.none ?? 'Other'];
    else for (const s of sections) s.cells.pop();
  }

  return {
    artifactId: artifact.id,
    projectId,
    version: artifact.version ?? 0,
    kindLabel: template.label,
    title: content.name?.trim() || artifact.title,
    summary: content.summary?.trim() ?? '',
    basedOn: content.basedOn?.trim() ?? '',
    url,
    layout: columnsLayout ? 'columns' : 'stack',
    columns,
    sections,
  };
}

/** A short hash of everything a frame shows. */
export function modelHash(model: DesignModel): string {
  const text = JSON.stringify(model);
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

/** Reads a frame's plugin data; null when it isn't a placed artifact. */
export function readPlacedTag(raw: string): PlacedTag | null {
  if (!raw) return null;
  try {
    const tag = JSON.parse(raw) as Partial<PlacedTag>;
    if (!tag.artifactId || !tag.projectId || !tag.serverId || typeof tag.version !== 'number') {
      return null;
    }
    return tag as PlacedTag;
  } catch {
    return null;
  }
}
