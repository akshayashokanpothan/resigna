import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

const { notEnoughSourcesMessage } = await import('./patterns.server');

const a = { id: 'a', title: 'Rukmini- Mentor' };
const b = { id: 'b', title: 'Nishant menyor' };
const c = { id: 'c', title: 'Srishti - Mentor' };

describe('notEnoughSourcesMessage', () => {
  it('names the source with quotes and the next one to open', () => {
    const msg = notEnoughSourcesMessage([a, b, c], new Set(['a']));
    expect(msg).toContain('Only “Rukmini- Mentor” has accepted quotes so far.');
    expect(msg).toContain('such as “Nishant menyor”');
    expect(msg).toContain('Find evidence');
  });

  it('says when no source has accepted quotes', () => {
    const msg = notEnoughSourcesMessage([a, b, c], new Set());
    expect(msg).toContain('None of your 3 sources has accepted quotes yet.');
    expect(msg).toContain('Open “Rukmini- Mentor”');
  });

  it('asks for more sources when there are fewer than two', () => {
    expect(notEnoughSourcesMessage([], new Set())).toMatch(/^Add at least two sources/);
    expect(notEnoughSourcesMessage([a], new Set(['a']))).toMatch(/^Add a second source/);
  });
});
