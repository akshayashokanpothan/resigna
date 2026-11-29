// @vitest-environment node
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { createOffsetMap, sliceByCodePoints } from '@/shared/utils/text-offsets';
import { formatFor, normalizeText } from './normalize';
import {
  findTurns,
  matchSpeakers,
  parseTimestampMs,
  segmentPlainText,
  summarizeSpeakers,
  type Segment,
} from './segment';

vi.mock('server-only', () => ({}));

const fixture = (name: string) => join(__dirname, '__fixtures__', name);

/** Every segment must be an exact, trimmed span of the text, in code points. */
function expectExactSpans(text: string, segments: Segment[]) {
  const cpLength = [...text].length;
  segments.forEach((s, i) => {
    expect(s.ordinal).toBe(i);
    expect(s.endOffset).toBeGreaterThan(s.startOffset);
    expect(s.endOffset).toBeLessThanOrEqual(cpLength);
    const span = sliceByCodePoints(text, s.startOffset, s.endOffset);
    expect(span).toBe(span.trim());
    expect(span.length).toBeGreaterThan(0);
    // Postgres substr(text, start + 1, len) counts code points.
    expect([...text].slice(s.startOffset, s.endOffset).join('')).toBe(span);
  });
}

describe('offsets', () => {
  it('counts code points, not UTF-16 units', () => {
    const text = 'a😬b';
    const map = createOffsetMap(text);
    expect(map.length).toBe(3);
    expect(map.toCodePoint(3)).toBe(2); // index of "b"
    expect(map.toUtf16(2)).toBe(3);
    expect(sliceByCodePoints(text, 1, 2)).toBe('😬');
  });
});

describe('timestamps', () => {
  it('parses h:mm:ss, mm:ss and milliseconds', () => {
    expect(parseTimestampMs('00:01:02.500')).toBe(62_500);
    expect(parseTimestampMs('1:02')).toBe(62_000);
    expect(parseTimestampMs('01:00:00,1')).toBe(3_600_100);
    expect(parseTimestampMs('99:99')).toBeNull();
  });
});

describe('plain text', () => {
  it('finds speaker turns with timestamps and keeps the preamble', () => {
    const text =
      'Session 4 notes\n\n[00:00:05] Interviewer: How did booking go?\n[00:00:09] P04: I wasn’t sure 😬\nit was confirmed.\nInterviewer: Thanks.';
    const segments = segmentPlainText(text);
    expectExactSpans(text, segments);
    expect(segments.map((s) => [s.kind, s.speaker])).toEqual([
      ['paragraph', null],
      ['turn', 'Interviewer'],
      ['turn', 'P04'],
      ['turn', 'Interviewer'],
    ]);
    expect(segments[1]!.startMs).toBe(5000);
    expect(segments[1]!.endMs).toBe(9000);
    expect(sliceByCodePoints(text, segments[2]!.startOffset, segments[2]!.endOffset)).toBe(
      '[00:00:09] P04: I wasn’t sure 😬\nit was confirmed.',
    );
  });

  it('reads prose as paragraphs, not turns', () => {
    const text = 'Note: one thing.\n\nThe patient called twice.\n\nSecond paragraph here.';
    expect(findTurns(text)).toBeNull();
    const segments = segmentPlainText(text);
    expectExactSpans(text, segments);
    expect(segments.map((s) => s.kind)).toEqual(['paragraph', 'paragraph', 'paragraph']);
  });

  it('normalizes line endings and BOM', () => {
    const n = normalizeText('plain', '﻿A: hi\r\nB: there\r\n\r\n\r\n\r\nA: bye  ');
    expect(n.text).toBe('A: hi\nB: there\n\nA: bye');
    expectExactSpans(n.text, n.segments);
  });
});

describe('subtitles', () => {
  it('turns WebVTT cues into merged speaker turns with times', () => {
    const n = normalizeText('vtt', readFileSync(fixture('interview.vtt'), 'utf8'));
    expect(n.normalizer).toBe('vtt-cues');
    expect(n.text).toBe(
      "Interviewer: How did booking go?\n\nP04: I wasn't sure it was confirmed, so I called the hospital again.",
    );
    expectExactSpans(n.text, n.segments);
    expect(n.segments.map((s) => [s.speaker, s.startMs, s.endMs])).toEqual([
      ['Interviewer', 1000, 4500],
      ['P04', 5000, 12250],
    ]);
  });

  it('reads SRT with CRLF and "Name:" speakers', () => {
    const n = normalizeText('srt', readFileSync(fixture('interview.srt'), 'utf8'));
    expect(n.text).toBe('Moderator: Tell me more.\n\nSam: I gave up and went to the desk.');
    expectExactSpans(n.text, n.segments);
    expect(summarizeSpeakers(n.segments).map((s) => [s.speaker, s.isResearcher])).toEqual([
      ['Moderator', true],
      ['Sam', false],
    ]);
  });

  it('detects pasted subtitles', () => {
    expect(formatFor(null, null, 'WEBVTT\n\n00:01.000 --> 00:02.000\nHi')).toBe('vtt');
    expect(formatFor('notes.txt', 'text/plain', 'Interviewer: hi')).toBe('plain');
  });
});

describe('CSV', () => {
  it('writes one readable block per row and skips empty rows', () => {
    const n = normalizeText('csv', readFileSync(fixture('survey.csv'), 'utf8'));
    expect(n.normalizer).toBe('csv-rows');
    expect(n.segments).toHaveLength(2);
    expectExactSpans(n.text, n.segments);
    expect(
      n.text.startsWith(
        'Row 1\nRespondent ID: 101\nHow easy was booking?: 2\nWhy?: The form kept timing out',
      ),
    ).toBe(true);
    expect(n.segments[0]!.speaker).toBe('101');
    expect(n.segments[0]!.fields).toEqual({
      'Respondent ID': '101',
      'How easy was booking?': '2',
      'Why?': 'The form kept timing out',
    });
  });
});

describe('binary files', () => {
  it('reads Word documents into turns', async () => {
    const { extractDocx } = await import('./extract.server');
    const n = await extractDocx(new Uint8Array(readFileSync(fixture('interview.docx'))));
    expectExactSpans(n.text, n.segments);
    expect(n.segments.filter((s) => s.kind === 'turn').map((s) => s.speaker)).toEqual([
      'Interviewer',
      'P04',
      'Interviewer',
      'P04',
    ]);
    expect(n.text).toContain('confirmed 😬, so I called again.');
  });

  it('reads PDF pages with page numbers', async () => {
    const { extractPdf } = await import('./extract.server');
    const n = await extractPdf(new Uint8Array(readFileSync(fixture('report.pdf'))));
    expectExactSpans(n.text, n.segments);
    expect(n.text).toContain('Most patients book by phone.');
    expect(n.text).toContain('Reminders reduce no-shows.');
    expect(new Set(n.segments.map((s) => s.pageNumber))).toEqual(new Set([1, 2]));
  });

  it('rejects files that are not what they claim', async () => {
    const { extractDocx, extractPdf, ExtractionError } = await import('./extract.server');
    await expect(extractPdf(new TextEncoder().encode('not a pdf'))).rejects.toBeInstanceOf(
      ExtractionError,
    );
    await expect(extractDocx(new TextEncoder().encode('not a docx'))).rejects.toBeInstanceOf(
      ExtractionError,
    );
  });
});

describe('speaker matching', () => {
  const participants = [
    { id: 'p4', label: 'P04' },
    { id: 'p7', label: 'P07' },
  ];

  it('matches labels and leaves researchers unmapped', () => {
    const m = matchSpeakers(
      [
        { speaker: 'Interviewer', segmentCount: 3, isResearcher: true },
        { speaker: 'p04', segmentCount: 2, isResearcher: false },
      ],
      participants,
      null,
    );
    expect(m.get('Interviewer')).toBeNull();
    expect(m.get('p04')).toBe('p4');
  });

  it('gives the source participant to the only other speaker', () => {
    const m = matchSpeakers(
      [
        { speaker: 'Moderator', segmentCount: 1, isResearcher: true },
        { speaker: 'Sam', segmentCount: 1, isResearcher: false },
      ],
      participants,
      'p7',
    );
    expect(m.get('Sam')).toBe('p7');
  });
});
