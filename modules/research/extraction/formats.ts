import Papa from 'papaparse';
import {
  findParagraphs,
  finalizeSegments,
  parseTimestampMs,
  type RawSegment,
  type Segment,
} from './segment';

/**
 * Converters from structured text formats to a readable source text plus its
 * segments. The original file stays in storage untouched; this text is what
 * researchers read and highlight.
 */

export interface NormalizedText {
  text: string;
  segments: Segment[];
}

const CUE_TIME =
  /^\s*((?:\d{1,2}:)?\d{1,2}:\d{2}[.,]\d{1,3})\s*-->\s*((?:\d{1,2}:)?\d{1,2}:\d{2}[.,]\d{1,3})/;

interface Cue {
  startMs: number | null;
  endMs: number | null;
  speaker: string | null;
  text: string;
}

function stripCueMarkup(line: string): { speaker: string | null; text: string } {
  let speaker: string | null = null;
  const voice = /<v(?:\.[^\s>]+)?\s+([^>]+)>/.exec(line);
  if (voice) speaker = voice[1]!.trim();
  const text = line
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .trim();
  if (!speaker) {
    const named = /^([A-Z][\p{L}\p{N} .'’_-]{0,39}|P\d{1,4}):\s+(.+)$/u.exec(text);
    if (named) return { speaker: named[1]!.trim(), text: named[2]!.trim() };
  }
  return { speaker, text };
}

/** Parses WebVTT or SRT cues. */
export function parseCues(raw: string): Cue[] {
  const blocks = raw
    .replace(/^﻿/, '')
    .replace(/\r\n?/g, '\n')
    .split(/\n[ \t]*\n/);
  const cues: Cue[] = [];
  for (const block of blocks) {
    const lines = block.split('\n').filter((l) => l.trim() !== '');
    const timeIndex = lines.findIndex((l) => CUE_TIME.test(l));
    if (timeIndex === -1) continue;
    const m = CUE_TIME.exec(lines[timeIndex]!)!;
    let speaker: string | null = null;
    const parts: string[] = [];
    for (const line of lines.slice(timeIndex + 1)) {
      const cleaned = stripCueMarkup(line);
      if (cleaned.speaker && !speaker) speaker = cleaned.speaker;
      if (cleaned.text) parts.push(cleaned.text);
    }
    if (parts.length === 0) continue;
    cues.push({
      startMs: parseTimestampMs(m[1]!),
      endMs: parseTimestampMs(m[2]!),
      speaker,
      text: parts.join(' '),
    });
  }
  return cues;
}

/**
 * Transcript text from cues: consecutive cues by the same speaker are merged
 * into one turn, written "Speaker: words". Each turn keeps its start and end time.
 */
export function cuesToText(cues: Cue[]): NormalizedText {
  const merged: Cue[] = [];
  for (const cue of cues) {
    const last = merged[merged.length - 1];
    if (last && cue.speaker && last.speaker === cue.speaker) {
      last.text += ` ${cue.text}`;
      last.endMs = cue.endMs ?? last.endMs;
    } else {
      merged.push({ ...cue });
    }
  }
  let text = '';
  const raw: RawSegment[] = [];
  for (const cue of merged) {
    if (text) text += '\n\n';
    const start = text.length;
    text += cue.speaker ? `${cue.speaker}: ${cue.text}` : cue.text;
    raw.push({
      kind: cue.speaker ? 'turn' : 'cue',
      start,
      end: text.length,
      speaker: cue.speaker,
      startMs: cue.startMs,
      endMs:
        cue.endMs != null && cue.startMs != null && cue.endMs >= cue.startMs ? cue.endMs : null,
    });
  }
  return { text, segments: finalizeSegments(text, raw) };
}

/** Columns that identify who answered a survey row. */
const RESPONDENT_COLUMN =
  /^(respondent|respondent id|participant|participant id|user|user id|name|email|customer|requester)$/i;

/**
 * A CSV export (survey, feedback, support tickets) as readable blocks, one per
 * row: "Question: answer" lines. Each row is a segment holding its fields.
 */
export function csvToText(raw: string): NormalizedText {
  const parsed = Papa.parse<Record<string, string>>(raw.replace(/^﻿/, ''), {
    header: true,
    skipEmptyLines: 'greedy',
    transformHeader: (h) => h.trim(),
  });
  const headers = (parsed.meta.fields ?? []).filter((h) => h !== '');
  const respondentColumn = headers.find((h) => RESPONDENT_COLUMN.test(h)) ?? null;
  let text = '';
  const segments: RawSegment[] = [];
  parsed.data.forEach((row, i) => {
    const fields: Record<string, string> = {};
    const lines: string[] = [];
    for (const h of headers) {
      const value = String(row[h] ?? '').trim();
      if (!value) continue;
      fields[h] = value;
      lines.push(`${h}: ${value.replace(/\s*\n\s*/g, ' ')}`);
    }
    // A row with no answers (only who answered, or nothing) is skipped.
    if (Object.keys(fields).every((h) => h === respondentColumn)) return;
    if (text) text += '\n\n';
    const start = text.length;
    text += `Row ${i + 1}\n${lines.join('\n')}`;
    segments.push({
      kind: 'row',
      start,
      end: text.length,
      speaker: respondentColumn ? (fields[respondentColumn] ?? null) : null,
      fields,
    });
  });
  return { text, segments: finalizeSegments(text, segments) };
}

/** PDF pages joined by blank lines; paragraphs within each page carry the page number. */
export function pagesToText(pages: string[]): NormalizedText {
  let text = '';
  const raw: RawSegment[] = [];
  pages.forEach((page, i) => {
    const clean = normalizeWhitespace(page);
    if (!clean) return;
    if (text) text += '\n\n';
    const start = text.length;
    text += clean;
    for (const p of findParagraphs(text, start, text.length)) {
      raw.push({ ...p, pageNumber: i + 1 });
    }
  });
  return { text, segments: finalizeSegments(text, raw) };
}

/** Line endings to \n, no BOM, no trailing spaces, at most one blank line in a row. */
export function normalizeWhitespace(text: string): string {
  return text
    .replace(/^﻿/, '')
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** "Akshay Ashokan   0:03" or "Speaker 1 (00:01:02)": a name, then a time, alone on a line (Teams, Otter). */
const HEADER_LINE =
  /^[ \t]*([A-Z][\p{L}\p{N} .'’_-]{0,39}?|P\d{1,4})[ \t]*(?:[|·-][ \t]*)?\(?(\d{1,2}:\d{2}(?::\d{2})?)\)?[ \t]*$/u;
/** A time alone on a line (Google Meet writes one every few minutes). */
const TIME_LINE = /^[ \t]*\[?(\d{1,2}:\d{2}(?::\d{2})?)\]?[ \t]*$/;
/** "Name: words" (Google Meet, Zoom text exports). */
const NAMED_LINE = /^[ \t]*([A-Z][\p{L}\p{N} .'’()_-]{0,39}|P\d{1,4}):[ \t]+(\S.*)$/u;

/**
 * Meeting transcripts saved as text or Word from Teams, Otter or Google Meet.
 * Teams and Otter put "Name  0:03" on its own line above what was said;
 * Meet puts a time on its own line every few minutes above "Name: words" lines.
 * Returns null unless the text clearly has one of these layouts.
 */
export function parseMeetingTranscript(raw: string): Cue[] | null {
  const lines = raw.replace(/^﻿/, '').replace(/\r\n?/g, '\n').split('\n');
  const headers = lines.filter((l) => HEADER_LINE.test(l)).length;
  const times = lines.filter((l) => TIME_LINE.test(l)).length;
  const named = lines.filter((l) => NAMED_LINE.test(l)).length;

  const cues: Cue[] = [];
  const finish = () => {
    const last = cues[cues.length - 1];
    if (last && !last.text.trim()) cues.pop();
  };

  if (headers >= 2) {
    // Teams / Otter: a header line opens a turn, the lines under it are what was said.
    let preamble = '';
    for (const line of lines) {
      const h = HEADER_LINE.exec(line);
      if (h) {
        finish();
        cues.push({
          startMs: parseTimestampMs(h[2]!),
          endMs: null,
          speaker: h[1]!.trim(),
          text: '',
        });
        continue;
      }
      const t = line.trim();
      if (!t) continue;
      const last = cues[cues.length - 1];
      if (last) last.text = last.text ? `${last.text} ${t}` : t;
      else preamble = preamble ? `${preamble} ${t}` : t;
    }
    finish();
    if (preamble) cues.unshift({ startMs: null, endMs: null, speaker: null, text: preamble });
  } else if (times >= 1 && named >= 2) {
    // Google Meet: time lines mark the clock; "Name: words" lines are the turns.
    let clock: number | null = null;
    for (const line of lines) {
      const tm = TIME_LINE.exec(line);
      if (tm) {
        clock = parseTimestampMs(tm[1]!);
        continue;
      }
      const t = line.trim();
      if (!t) continue;
      const n = NAMED_LINE.exec(line);
      if (n) {
        cues.push({ startMs: clock, endMs: null, speaker: n[1]!.trim(), text: n[2]!.trim() });
        clock = null;
        continue;
      }
      const last = cues[cues.length - 1];
      if (last) last.text = `${last.text} ${t}`;
      else cues.push({ startMs: null, endMs: null, speaker: null, text: t });
    }
  } else {
    return null;
  }

  const turns = cues.filter((c) => c.speaker);
  if (turns.length < 2) return null;
  // A handful of names, as in a conversation, not a list of headings.
  const distinct = new Set(turns.map((c) => c.speaker!.toLowerCase()));
  if (distinct.size > Math.max(8, turns.length / 2)) return null;
  // Each turn ends when the next one with a time starts.
  for (let i = 0; i < cues.length; i++) {
    const next = cues.slice(i + 1).find((c) => c.startMs != null);
    const start = cues[i]!.startMs;
    if (start != null && next?.startMs != null && next.startMs >= start)
      cues[i]!.endMs = next.startMs;
  }
  return cues;
}
