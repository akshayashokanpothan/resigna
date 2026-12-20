import { describe, expect, it } from 'vitest';
import { GUIDES, GUIDE_STAGES, searchGuides } from './guides.domain';
import { TOUR_STOPS, stopsForScreen, tourScreen } from './tour.domain';

describe('guides', () => {
  it('has unique ids and every stage used is known', () => {
    expect(new Set(GUIDES.map((g) => g.id)).size).toBe(GUIDES.length);
    for (const g of GUIDES) expect(GUIDE_STAGES).toContain(g.stage);
  });

  it('returns everything for an empty search', () => {
    expect(searchGuides('')).toHaveLength(GUIDES.length);
  });

  it('matches keywords and requires every word', () => {
    expect(searchGuides('csv').map((g) => g.id)).toEqual(['add-sources']);
    expect(searchGuides('themes sort').map((g) => g.id)).toEqual(['themes']);
    expect(searchGuides('nonsense')).toEqual([]);
  });

  it('filters by stage', () => {
    expect(searchGuides('', 'Act').every((g) => g.stage === 'Act')).toBe(true);
  });

  it('only names engines by their product names', () => {
    const text = JSON.stringify(GUIDES) + JSON.stringify(TOUR_STOPS);
    expect(text).not.toMatch(/\b(Sarvam|Claude|Gemini|OpenAI|Anthropic)\b/);
  });
});

describe('tour stops', () => {
  it('maps paths to screens', () => {
    expect(tourScreen('/overview')).toBe('home');
    expect(tourScreen('/projects/abc')).toBe('project');
    expect(tourScreen('/settings')).toBeNull();
    expect(stopsForScreen('home').length).toBeGreaterThan(0);
  });

  it('keeps pill labels short', () => {
    for (const s of TOUR_STOPS) expect(s.label.length).toBeLessThanOrEqual(28);
  });
});
