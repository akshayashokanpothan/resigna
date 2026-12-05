import { describe, expect, it } from 'vitest';
import { addScreenshots, formatIssueRef, safeFileName } from './feedback.domain';

const img = (name: string, size = 1000, type = 'image/png') =>
  new File([new Uint8Array(size)], name, { type });

describe('formatIssueRef', () => {
  it('pads to four digits', () => {
    expect(formatIssueRef(42)).toBe('RSG-0042');
    expect(formatIssueRef(12345)).toBe('RSG-12345');
  });
});

describe('addScreenshots', () => {
  it('keeps at most three images', () => {
    const { files, notice } = addScreenshots(
      [img('a.png'), img('b.png')],
      [img('c.png'), img('d.png')],
    );
    expect(files.map((f) => f.name)).toEqual(['a.png', 'b.png', 'c.png']);
    expect(notice).toMatch(/up to 3/);
  });
  it('leaves out files that are too big or not images', () => {
    const { files, notice } = addScreenshots(
      [],
      [img('big.png', 6 * 1024 * 1024), img('doc.pdf', 10, 'application/pdf'), img('ok.png')],
    );
    expect(files.map((f) => f.name)).toEqual(['ok.png']);
    expect(notice).not.toBeNull();
  });
  it('has no notice when everything fits', () => {
    expect(addScreenshots([], [img('a.png')]).notice).toBeNull();
  });
});

describe('safeFileName', () => {
  it('removes characters that break a storage path', () => {
    expect(safeFileName('Screen Shot 2026/12 05.png')).toBe('Screen-Shot-2026-12-05.png');
    expect(safeFileName('///')).toBe('screenshot.png');
  });
});
