import type {
  Evidence,
  Observation,
  ObservationKind,
  SourceSegment,
  TagCategory,
} from '../types/knowledge.types';

export const OBSERVATION_KIND_LABELS: Record<ObservationKind, string> = {
  behaviour: 'Behaviour',
  pain_point: 'Pain point',
  need: 'Need',
  goal: 'Goal',
  motivation: 'Motivation',
  expectation: 'Expectation',
  other: 'Other',
};

export const TAG_CATEGORY_LABELS: Record<TagCategory, string> = {
  theme: 'Theme',
  pain_point: 'Pain point',
  need: 'Need',
  behaviour: 'Behaviour',
  emotion: 'Emotion',
  persona_trait: 'Persona trait',
  journey_stage: 'Journey stage',
  custom: 'Custom',
};

/** 75000 → "1:15", 3_725_000 → "1:02:05". */
export function formatMs(ms: number): string {
  const total = Math.floor(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const ss = String(s).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

/**
 * Cuts [start, end) of the text into pieces at every highlight boundary, so
 * each piece is one text node with a known offset (used to map a browser
 * selection back to text offsets). Offsets are UTF-16 indexes.
 */
export interface Piece {
  start: number;
  end: number;
  evidenceIds: string[];
}

export function pieces(
  start: number,
  end: number,
  highlights: { id: string; start: number; end: number }[],
): Piece[] {
  const cuts = new Set([start, end]);
  for (const h of highlights) {
    if (h.end <= start || h.start >= end) continue;
    cuts.add(Math.max(start, h.start));
    cuts.add(Math.min(end, h.end));
  }
  const sorted = [...cuts].sort((a, b) => a - b);
  const out: Piece[] = [];
  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i]!;
    const b = sorted[i + 1]!;
    if (b <= a) continue;
    out.push({
      start: a,
      end: b,
      evidenceIds: highlights.filter((h) => h.start < b && h.end > a).map((h) => h.id),
    });
  }
  return out;
}

/** Shrinks [start, end) so it doesn't begin or end with whitespace. */
export function trimRange(text: string, start: number, end: number): [number, number] | null {
  let a = Math.max(0, Math.min(start, end));
  let b = Math.min(text.length, Math.max(start, end));
  while (a < b && /\s/.test(text[a]!)) a++;
  while (b > a && /\s/.test(text[b - 1]!)) b--;
  return b > a ? [a, b] : null;
}

/** The segment holding a code point offset. */
export function segmentAt(segments: SourceSegment[], offset: number): SourceSegment | null {
  return segments.find((s) => s.startOffset <= offset && offset < s.endOffset) ?? null;
}

/** Text from the start of a turn's "Speaker: " label, which isn't part of the quote. */
export function stripSpeakerLabel(text: string, start: number, speaker: string | null): number {
  if (!speaker) return start;
  const head = text.slice(start, start + speaker.length + 40);
  const m = new RegExp(
    `^\\s*(?:\\[?[\\d:.,]+\\]?\\s+(?:-\\s+)?)?${speaker.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*:\\s*`,
  ).exec(head);
  return m ? start + m[0].length : start;
}

export function evidenceLabel(e: Pick<Evidence, 'content'>, max = 140): string {
  return e.content.length > max ? `${e.content.slice(0, max - 1)}…` : e.content;
}

/** What a researcher has kept from one source so far, for the summary line above the panels. */
export function summariseSource(
  accepted: Pick<Evidence, 'tags' | 'observationIds'>[],
  observations: Pick<Observation, 'id' | 'validationStatus' | 'tags'>[],
): { evidence: number; observations: number; tags: number } {
  const keptObservations = new Map(
    observations.filter((o) => o.validationStatus === 'accepted').map((o) => [o.id, o]),
  );
  const linked = new Set<string>();
  const tags = new Set<string>();
  for (const e of accepted) {
    for (const t of e.tags) tags.add(t.id);
    for (const id of e.observationIds) {
      const o = keptObservations.get(id);
      if (!o) continue;
      linked.add(id);
      for (const t of o.tags) tags.add(t.id);
    }
  }
  return { evidence: accepted.length, observations: linked.size, tags: tags.size };
}

const countOf = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** "9 pieces of evidence · 11 observations · 14 tags", or null before anything is kept. */
export function describeKept(s: { evidence: number; observations: number; tags: number }) {
  if (s.evidence + s.observations + s.tags === 0) return null;
  return [
    countOf(s.evidence, 'piece of evidence', 'pieces of evidence'),
    countOf(s.observations, 'observation', 'observations'),
    countOf(s.tags, 'tag', 'tags'),
  ].join(' · ');
}

export type SourceNextStep =
  | { kind: 'review'; count: number }
  | { kind: 'evidence' }
  | { kind: 'observations' }
  | { kind: 'tags' }
  | { kind: 'done' };

/** What to do next on a source: review waiting suggestions, then evidence, observations, tags, then move on. */
export function sourceNextStep(
  kept: { evidence: number; observations: number; tags: number },
  waiting: number,
): SourceNextStep {
  if (waiting > 0) return { kind: 'review', count: waiting };
  if (kept.evidence === 0) return { kind: 'evidence' };
  if (kept.observations === 0) return { kind: 'observations' };
  if (kept.tags === 0) return { kind: 'tags' };
  return { kind: 'done' };
}
