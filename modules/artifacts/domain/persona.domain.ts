import type {
  CitationInput,
  Cite,
  CiteKind,
  CiteRisk,
  PersonaContent,
  PersonaDoc,
  PersonaDraft,
  PersonaLine,
  PersonaSectionId,
} from '../types/artifacts.types';
import { PERSONA_SECTIONS } from '../types/artifacts.types';

export const PERSONA_SECTION_LABELS: Record<PersonaSectionId, string> = {
  goals: 'Goals',
  needs: 'Needs',
  painPoints: 'Pain points',
  behaviours: 'Behaviours',
  quotes: 'Quotes',
};

export const PERSONA_SECTION_HINTS: Record<PersonaSectionId, string> = {
  goals: 'What they are trying to get done.',
  needs: 'What they need from a product or service to get there.',
  painPoints: 'What gets in their way or frustrates them.',
  behaviours: 'What they do today, including habits and workarounds.',
  quotes: 'Their own words. Each quote opens in its source.',
};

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

const newId = () => crypto.randomUUID().slice(0, 8);

export const newLine = (text = '', cites: Cite[] = []): PersonaLine => ({
  id: newId(),
  text,
  cites,
});

export function emptyPersona(name = 'New persona'): PersonaDoc {
  return {
    name,
    summary: '',
    basedOn: '',
    sections: { goals: [], needs: [], painPoints: [], behaviours: [], quotes: [] },
  };
}

export const claimPath = (section: PersonaSectionId, index: number) =>
  `/sections/${section}/${index}`;

const COLUMN: Record<CiteKind, keyof Omit<CitationInput, 'claim_path'>> = {
  insight: 'insight_id',
  theme: 'theme_id',
  observation: 'observation_id',
  evidence: 'evidence_id',
  opportunity: 'opportunity_id',
};

/**
 * What a version stores: the persona's words, and one citation row per thing
 * each line cites (claim path = the line's place). Deleted citations cite
 * nothing and are left out; blank lines (no text, nothing cited) are dropped.
 */
export function toContent(
  doc: PersonaDoc,
  restoredFrom?: number,
): { content: PersonaContent; citations: CitationInput[] } {
  const citations: CitationInput[] = [];
  const sections = {} as PersonaContent['sections'];
  for (const section of PERSONA_SECTIONS) {
    const kept = doc.sections[section].filter((l) => l.text.trim() || l.cites.some((c) => c.id));
    sections[section] = kept.map((l, n) => {
      const seen = new Set<string>();
      for (const c of l.cites) {
        if (!c.id || seen.has(`${c.kind}:${c.id}`)) continue;
        seen.add(`${c.kind}:${c.id}`);
        citations.push({ claim_path: claimPath(section, n), [COLUMN[c.kind]]: c.id });
      }
      return { id: l.id, text: l.text.trim() };
    });
  }
  return {
    content: {
      kind: 'persona',
      name: doc.name.trim() || 'Untitled persona',
      summary: doc.summary.trim(),
      basedOn: doc.basedOn.trim(),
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

/** A version's content and citations as a persona the page can show and edit. */
export function fromContent(content: Partial<PersonaContent>, cites: StoredCite[]): PersonaDoc {
  const byPath = new Map<string, Cite[]>();
  for (const { claimPath: path, ...cite } of cites) {
    byPath.set(path, [...(byPath.get(path) ?? []), cite]);
  }
  const doc = emptyPersona(content.name ?? 'Untitled persona');
  doc.summary = content.summary ?? '';
  doc.basedOn = content.basedOn ?? '';
  for (const section of PERSONA_SECTIONS) {
    doc.sections[section] = (content.sections?.[section] ?? []).map((l, n) => ({
      id: l.id || newId(),
      text: l.text ?? '',
      cites: byPath.get(claimPath(section, n)) ?? [],
    }));
  }
  return doc;
}

/** Labels for a draft's citations, from the project's insights and their quotes. */
export interface CiteLabels {
  insights: Map<string, string>;
  quotes: Map<string, { text: string; sourceId: string | null; participant: string | null }>;
}

/** A persona draft from the AI route, as a persona the page can review before saving. */
export function fromDraft(draft: PersonaDraft, labels: CiteLabels): PersonaDoc {
  const insight = (id: string): Cite => ({
    kind: 'insight',
    id,
    label: labels.insights.get(id) ?? 'Insight',
  });
  const quote = (id: string): Cite => {
    const q = labels.quotes.get(id);
    return {
      kind: 'evidence',
      id,
      label: q?.text ?? 'Quote',
      sourceId: q?.sourceId ?? null,
      participant: q?.participant ?? null,
    };
  };
  const doc = emptyPersona(draft.name);
  doc.summary = draft.summary;
  doc.basedOn = draft.basedOn;
  for (const section of ['goals', 'needs', 'painPoints', 'behaviours'] as const) {
    doc.sections[section] = draft[section].map((l) =>
      newLine(l.text, [...l.insightIds.map(insight), ...l.evidenceIds.map(quote)]),
    );
  }
  doc.sections.quotes = draft.quotes.map((id) => newLine('', [quote(id)]));
  return doc;
}

export type LineSupport = 'supported' | 'weakened' | 'unsupported';

/**
 * Whether a line still stands: supported when every citation holds, weakened
 * when some no longer do, unsupported when none do (or it cites nothing).
 */
export function lineSupport(line: PersonaLine): LineSupport {
  const holding = line.cites.filter((c) => c.id && !c.risk).length;
  if (holding === 0) return 'unsupported';
  return holding < line.cites.length ? 'weakened' : 'supported';
}

/** Lines that need a look, across the persona. */
export function flaggedLines(doc: PersonaDoc): number {
  return PERSONA_SECTIONS.reduce(
    (n, s) => n + doc.sections[s].filter((l) => lineSupport(l) !== 'supported').length,
    0,
  );
}

export function lineCount(doc: PersonaDoc): number {
  return PERSONA_SECTIONS.reduce((n, s) => n + doc.sections[s].length, 0);
}

export const ARTIFACT_TYPE_LABELS: Record<string, string> = {
  persona: 'Persona',
  journey_map: 'Journey map',
  report: 'Report',
  summary: 'Summary',
  opportunity_map: 'Opportunity map',
  affinity_map: 'Affinity map',
  presentation: 'Presentation',
};
