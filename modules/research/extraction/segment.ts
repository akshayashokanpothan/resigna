import { createOffsetMap } from '@/shared/utils/text-offsets';

/**
 * Rule-based segmentation (roadmap Phase 3): split a source's text into speaker
 * turns, transcript cues, survey rows, pages or paragraphs, each with exact
 * code point offsets into the text. No AI. Segments are structure; evidence is
 * what a researcher picks out of them.
 */

export type SegmentKind = 'turn' | 'paragraph' | 'cue' | 'row' | 'page';

export interface Segment {
  ordinal: number;
  kind: SegmentKind;
  /** Code point offsets, end exclusive. */
  startOffset: number;
  endOffset: number;
  speaker: string | null;
  startMs: number | null;
  endMs: number | null;
  pageNumber: number | null;
  fields: Record<string, string> | null;
}

/** A segment as found, with UTF-16 offsets, before conversion. */
export interface RawSegment {
  kind: SegmentKind;
  start: number;
  end: number;
  speaker?: string | null;
  startMs?: number | null;
  endMs?: number | null;
  pageNumber?: number | null;
  fields?: Record<string, string> | null;
}

export interface SpeakerSummary {
  speaker: string;
  segmentCount: number;
  isResearcher: boolean;
}

const RESEARCHER_LABEL =
  /^(interviewer|moderator|researcher|facilitator|host|int|mod|ux researcher|q)$/i;

/** True for labels that name the person running the session rather than a participant. */
export function isResearcherLabel(speaker: string): boolean {
  return RESEARCHER_LABEL.test(speaker.trim());
}

/**
 * A speaker turn starts a line: an optional timestamp, a short label, then a
 * colon. "Interviewer:", "P04:", "Dr. Rao:", "[00:01:23] Sam:", "00:01:23 Sam:".
 */
const TURN_LINE =
  /^[ \t]*(?:\[?(\d{1,2}:\d{2}(?::\d{2})?(?:[.,]\d{1,3})?)\]?[ \t]+(?:-[ \t]+)?)?([A-Z][\p{L}\p{N} .'’()_-]{0,39}|P\d{1,4}|[\p{L}]{1,20}\d{0,4})[ \t]*:[ \t]+(?=\S)/u;

export function parseTimestampMs(stamp: string): number | null {
  const m = /^(?:(\d{1,2}):)?(\d{1,2}):(\d{2})(?:[.,](\d{1,3}))?$/.exec(stamp.trim());
  if (!m) return null;
  const hours = Number(m[1] ?? 0);
  const minutes = Number(m[2]);
  const seconds = Number(m[3]);
  const ms = m[4] ? Number(m[4].padEnd(3, '0')) : 0;
  if (minutes > 59 || seconds > 59) return null;
  return ((hours * 60 + minutes) * 60 + seconds) * 1000 + ms;
}

interface Line {
  start: number;
  end: number;
  text: string;
}

function splitLines(text: string): Line[] {
  const lines: Line[] = [];
  let start = 0;
  for (let i = 0; i <= text.length; i++) {
    if (i === text.length || text[i] === '\n') {
      lines.push({ start, end: i, text: text.slice(start, i) });
      start = i + 1;
    }
  }
  return lines;
}

/** Trims whitespace off both ends of [start, end). Returns null if nothing is left. */
function trimSpan(text: string, start: number, end: number): [number, number] | null {
  while (start < end && /\s/.test(text[start]!)) start++;
  while (end > start && /\s/.test(text[end - 1]!)) end--;
  return end > start ? [start, end] : null;
}

/** Speaker turns, when at least two lines look like "Label: text". */
export function findTurns(text: string): RawSegment[] | null {
  const lines = splitLines(text);
  const starts: { line: Line; speaker: string; startMs: number | null }[] = [];
  for (const line of lines) {
    const m = TURN_LINE.exec(line.text);
    if (m) {
      starts.push({
        line,
        speaker: m[2]!.trim(),
        startMs: m[1] ? parseTimestampMs(m[1]) : null,
      });
    }
  }
  if (starts.length < 2) return null;
  // Most turns should come from a handful of labels; otherwise "Note: ..." lines in prose
  // would be read as a transcript.
  const distinct = new Set(starts.map((s) => s.speaker.toLowerCase()));
  if (distinct.size > Math.max(8, starts.length / 2)) return null;

  const segments: RawSegment[] = [];
  const firstStart = starts[0]!.line.start;
  const preamble = trimSpan(text, 0, firstStart);
  if (preamble) segments.push({ kind: 'paragraph', start: preamble[0], end: preamble[1] });
  starts.forEach((s, i) => {
    const end = i + 1 < starts.length ? starts[i + 1]!.line.start : text.length;
    const span = trimSpan(text, s.line.start, end);
    if (!span) return;
    const next = starts[i + 1];
    segments.push({
      kind: 'turn',
      start: span[0],
      end: span[1],
      speaker: s.speaker,
      startMs: s.startMs,
      endMs:
        next?.startMs != null && s.startMs != null && next.startMs >= s.startMs
          ? next.startMs
          : null,
    });
  });
  return segments;
}

/** Paragraphs separated by blank lines. */
export function findParagraphs(text: string, offset = 0, end = text.length): RawSegment[] {
  const segments: RawSegment[] = [];
  const blank = /\n[ \t]*\n/g;
  blank.lastIndex = offset;
  let start = offset;
  const body = text.slice(0, end);
  let m: RegExpExecArray | null;
  while ((m = blank.exec(body))) {
    const span = trimSpan(text, start, m.index);
    if (span) segments.push({ kind: 'paragraph', start: span[0], end: span[1] });
    start = m.index + m[0].length;
  }
  const last = trimSpan(text, start, end);
  if (last) segments.push({ kind: 'paragraph', start: last[0], end: last[1] });
  return segments;
}

/** Converts UTF-16 segments to code point offsets and numbers them. */
export function finalizeSegments(text: string, raw: RawSegment[]): Segment[] {
  const map = createOffsetMap(text);
  return raw
    .filter((s) => s.end > s.start)
    .sort((a, b) => a.start - b.start)
    .map((s, ordinal) => ({
      ordinal,
      kind: s.kind,
      startOffset: map.toCodePoint(s.start),
      endOffset: map.toCodePoint(s.end),
      speaker: s.speaker ?? null,
      startMs: s.startMs ?? null,
      endMs: s.endMs ?? null,
      pageNumber: s.pageNumber ?? null,
      fields: s.fields ?? null,
    }));
}

/** Turns if the text reads as a transcript, else paragraphs. */
export function segmentPlainText(text: string): Segment[] {
  return finalizeSegments(text, findTurns(text) ?? findParagraphs(text));
}

/**
 * Each speaker and how many turns they have. Labels like "Interviewer" mark the
 * researcher. When no label does (meeting tools write real names), and a
 * transcript has two or more speakers, the one who clearly asks the questions
 * is taken to be the researcher; the text is needed for that.
 */
export function summarizeSpeakers(segments: Segment[], text?: string): SpeakerSummary[] {
  const counts = new Map<string, number>();
  const questions = new Map<string, number>();
  const cps = text ? [...text] : null;
  for (const s of segments) {
    if (!s.speaker) continue;
    counts.set(s.speaker, (counts.get(s.speaker) ?? 0) + 1);
    if (cps && cps.slice(s.startOffset, s.endOffset).join('').includes('?')) {
      questions.set(s.speaker, (questions.get(s.speaker) ?? 0) + 1);
    }
  }
  const summaries = [...counts.entries()]
    .map(([speaker, segmentCount]) => ({
      speaker,
      segmentCount,
      isResearcher: isResearcherLabel(speaker),
    }))
    .sort((a, b) => b.segmentCount - a.segmentCount || a.speaker.localeCompare(b.speaker));
  if (cps && summaries.length >= 2 && !summaries.some((s) => s.isResearcher)) {
    const share = (s: SpeakerSummary) => (questions.get(s.speaker) ?? 0) / s.segmentCount;
    const ranked = [...summaries].sort((a, b) => share(b) - share(a));
    const top = ranked[0]!;
    const next = ranked[1]!;
    // Asks in at least half their turns, at least twice as often as anyone else.
    if (top.segmentCount >= 2 && share(top) >= 0.5 && share(top) >= 2 * share(next)) {
      top.isResearcher = true;
    }
  }
  return summaries;
}

/**
 * Which participant each speaker is. A speaker whose label matches a
 * participant's label (P04 = P04) is that participant. If the source belongs to
 * one participant and exactly one non-researcher speaker is left, it is them.
 */
export function matchSpeakers(
  speakers: SpeakerSummary[],
  participants: { id: string; label: string }[],
  sourceParticipantId: string | null,
): Map<string, string | null> {
  const byLabel = new Map(participants.map((p) => [p.label.trim().toLowerCase(), p.id]));
  const result = new Map<string, string | null>();
  for (const s of speakers) {
    result.set(s.speaker, s.isResearcher ? null : (byLabel.get(s.speaker.toLowerCase()) ?? null));
  }
  if (sourceParticipantId && participants.some((p) => p.id === sourceParticipantId)) {
    const unmatched = speakers.filter((s) => !s.isResearcher && !result.get(s.speaker));
    const alreadyUsed = [...result.values()].includes(sourceParticipantId);
    if (unmatched.length === 1 && !alreadyUsed)
      result.set(unmatched[0]!.speaker, sourceParticipantId);
  }
  return result;
}
