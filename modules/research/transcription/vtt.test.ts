import { describe, expect, it } from 'vitest';
import { chunksToVtt, formatDuration } from './vtt';
import { normalizeText } from '../extraction/normalize';

describe('chunksToVtt', () => {
  it('writes timed cues that Resigna reads back into segments', () => {
    const vtt = chunksToVtt([
      { start: 0, end: 3.6, text: " I copy last month's invoice." },
      { start: 3.6, end: null, text: ' It takes a whole afternoon.' },
      { start: 7, end: 8, text: ' It takes a whole afternoon.' },
      { start: 125.25, end: 127, text: ' [BLANK_AUDIO]' },
      { start: 3725, end: 3727.5, text: ' I double-check everything.' },
    ]);
    expect(vtt).toBe(
      "WEBVTT\n\n00:00:00.000 --> 00:00:03.600\nI copy last month's invoice.\n\n00:00:03.600 --> 00:00:07.000\nIt takes a whole afternoon.\n\n01:02:05.000 --> 01:02:07.500\nI double-check everything.\n",
    );
    const n = normalizeText('vtt', vtt);
    expect(n.normalizer).toBe('vtt-cues');
    expect(n.segments.map((s) => s.startMs)).toEqual([0, 3600, 3725000]);
  });

  it('formats lengths', () => {
    expect(formatDuration(65)).toBe('1:05');
    expect(formatDuration(3723)).toBe('1:02:03');
  });
});
