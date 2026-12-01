import type {
  ArtifactContent,
  ArtifactDoc,
  ArtifactDraft,
  ArtifactLine,
  CitationInput,
  Cite,
  CiteKind,
  CiteRisk,
  PersonaDraft,
  Stage,
  TemplateType,
} from '../types/artifacts.types';
import { DEFAULT_STAGES, templateOf, type SectionDef } from './templates';

export const CITE_RISK_LABELS: Record<CiteRisk, string> = {
  deleted: 'Deleted',
  rejected: 'Dismissed',
  consent_withdrawn: 'Consent withdrawn',
  no_evidence: 'No evidence left',
};

export const CITE_KIND_LABELS: Record<CiteKind, string> = {
  insight: 'Insight',
  theme: 'Theme',
  observation: 'Observation',
  evidence: 'Quote',
  opportunity: 'Opportunity',
};

export const ARTIFACT_TYPE_LABELS: Record<string, string> = {
  persona: 'Persona',
  journey_map: 'Journey map',
  report: 'Report',
  summary: 'Summary',
  opportunity_map: 'Opportunity map',
  affinity_map: 'Affinity map',
  presentation: 'Presentation',
};

const newId = () => crypto.randomUUID().slice(0, 8);

export const newLine = (text = '', cites: Cite[] = [], stage?: string): ArtifactLine => ({
  id: newId(),
  text,
  cites,
  ...(stage ? { stage } : {}),
});

export const newStage = (name: string): Stage => ({ id: newId(), name });

/** An empty artifact of a template; a journey map starts with three stages. */
export function emptyDoc(type: TemplateType, name?: string): ArtifactDoc {
  const t = templateOf(type);
  return {
    type: t.type,
    name: name ?? t.newName,
    summary: '',
    basedOn: '',
    stages: t.stages ? DEFAULT_STAGES.map(newStage) : [],
    sections: Object.fromEntries(t.sections.map((s) => [s.id, []])),
  };
}

export const claimPath = (section: string, index: number) => `/sections/${section}/${index}`;

const COLUMN: Record<CiteKind, keyof Omit<CitationInput, 'claim_path'>> = {
  insight: 'insight_id',
  theme: 'theme_id',
  observation: 'observation_id',
  evidence: 'evidence_id',
  opportunity: 'opportunity_id',
};

/**
 * What a version stores: the artifact's words, and one citation row per thing
 * each line cites (claim path = the line's place). Deleted citations cite
 * nothing and are left out; blank lines (no text, nothing cited) are dropped,
 * and a line whose stage was removed loses it.
 */
export function toContent(
  doc: ArtifactDoc,
  restoredFrom?: number,
): { content: ArtifactContent; citations: CitationInput[] } {
  const t = templateOf(doc.type);
  const stageIds = new Set(doc.stages.map((s) => s.id));
  const citations: CitationInput[] = [];
  const sections: ArtifactContent['sections'] = {};
  for (const { id: section } of t.sections) {
    const kept = (doc.sections[section] ?? []).filter(
      (l) => l.text.trim() || l.cites.some((c) => c.id),
    );
    sections[section] = kept.map((l, n) => {
      const seen = new Set<string>();
      for (const c of l.cites) {
        if (!c.id || seen.has(`${c.kind}:${c.id}`)) continue;
        seen.add(`${c.kind}:${c.id}`);
        citations.push({ claim_path: claimPath(section, n), [COLUMN[c.kind]]: c.id });
      }
      return {
        id: l.id,
        text: l.text.trim(),
        ...(t.stages && l.stage && stageIds.has(l.stage) ? { stage: l.stage } : {}),
      };
    });
  }
  return {
    content: {
      kind: t.type,
      name: doc.name.trim() || `Untitled ${t.label.toLowerCase()}`,
      summary: doc.summary.trim(),
      basedOn: doc.basedOn.trim(),
      ...(t.stages
        ? {
            stages: doc.stages
              .map((s) => ({ id: s.id, name: s.name.trim() }))
              .filter((s) => s.name),
          }
        : {}),
      sections,
      ...(restoredFrom ? { restoredFrom } : {}),
    },
    citations,
  };
}

/** A saved citation, with the labels the page shows. */
export interface StoredCite extends Cite {
  claimPath: string;
}

/** A version's content and citations as an artifact the page can show and edit. */
export function fromContent(
  type: string,
  content: Partial<ArtifactContent>,
  cites: StoredCite[],
): ArtifactDoc {
  const byPath = new Map<string, Cite[]>();
  for (const { claimPath: path, ...cite } of cites) {
    byPath.set(path, [...(byPath.get(path) ?? []), cite]);
  }
  const t = templateOf(content.kind ?? type);
  const doc = emptyDoc(t.type, content.name ?? `Untitled ${t.label.toLowerCase()}`);
  doc.summary = content.summary ?? '';
  doc.basedOn = content.basedOn ?? '';
  if (t.stages) doc.stages = content.stages ?? [];
  for (const { id: section } of t.sections) {
    doc.sections[section] = (content.sections?.[section] ?? []).map((l, n) => ({
      id: l.id || newId(),
      text: l.text ?? '',
      cites: byPath.get(claimPath(section, n)) ?? [],
      ...(l.stage ? { stage: l.stage } : {}),
    }));
  }
  return doc;
}

/** Labels for a draft's citations, from the project's insights, opportunities and quotes. */
export interface CiteLabels {
  insights: Map<string, string>;
  opportunities?: Map<string, string>;
  quotes: Map<string, { text: string; sourceId: string | null; participant: string | null }>;
}

function citeMaker(labels: CiteLabels) {
  return {
    insight: (id: string): Cite => ({
      kind: 'insight',
      id,
      label: labels.insights.get(id) ?? 'Insight',
    }),
    opportunity: (id: string): Cite => ({
      kind: 'opportunity',
      id,
      label: labels.opportunities?.get(id) ?? 'Opportunity',
    }),
    quote: (id: string): Cite => {
      const q = labels.quotes.get(id);
      return {
        kind: 'evidence',
        id,
        label: q?.text ?? 'Quote',
        sourceId: q?.sourceId ?? null,
        participant: q?.participant ?? null,
      };
    },
  };
}

/** A persona draft from the AI route, as a persona the page can review before saving. */
export function fromPersonaDraft(draft: PersonaDraft, labels: CiteLabels): ArtifactDoc {
  const cite = citeMaker(labels);
  const doc = emptyDoc('persona', draft.name);
  doc.summary = draft.summary;
  doc.basedOn = draft.basedOn;
  for (const section of ['goals', 'needs', 'painPoints', 'behaviours'] as const) {
    doc.sections[section] = draft[section].map((l) =>
      newLine(l.text, [...l.insightIds.map(cite.insight), ...l.evidenceIds.map(cite.quote)]),
    );
  }
  doc.sections.quotes = draft.quotes.map((id) => newLine('', [cite.quote(id)]));
  return doc;
}

/** Any other template's draft, as an artifact the page can review before saving. */
export function fromDraft(draft: ArtifactDraft, labels: CiteLabels): ArtifactDoc {
  const cite = citeMaker(labels);
  const doc = emptyDoc(draft.type, draft.name);
  doc.summary = draft.summary;
  doc.basedOn = draft.basedOn;
  if (templateOf(draft.type).stages) doc.stages = draft.stages;
  for (const l of draft.lines) {
    if (!doc.sections[l.section]) continue;
    doc.sections[l.section]!.push(
      newLine(
        l.text,
        [
          ...l.opportunityIds.map(cite.opportunity),
          ...l.insightIds.map(cite.insight),
          ...l.evidenceIds.map(cite.quote),
        ],
        l.stage,
      ),
    );
  }
  return doc;
}

export type LineSupport = 'supported' | 'weakened' | 'unsupported';

/**
 * Whether a line still stands: supported when every citation holds, weakened
 * when some no longer do, unsupported when none do (or it cites nothing). A
 * context line (background, method) needs no citation.
 */
export function lineSupport(line: ArtifactLine, section?: SectionDef): LineSupport {
  if (section?.cite === 'none' && line.cites.length === 0) return 'supported';
  const holding = line.cites.filter((c) => c.id && !c.risk).length;
  if (holding === 0) return 'unsupported';
  return holding < line.cites.length ? 'weakened' : 'supported';
}

/** Lines that need a look, across the artifact. */
export function flaggedLines(doc: ArtifactDoc): number {
  return templateOf(doc.type).sections.reduce(
    (n, s) =>
      n + (doc.sections[s.id] ?? []).filter((l) => lineSupport(l, s) !== 'supported').length,
    0,
  );
}

export function lineCount(doc: ArtifactDoc): number {
  return Object.values(doc.sections).reduce((n, lines) => n + lines.length, 0);
}
