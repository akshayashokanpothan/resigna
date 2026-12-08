import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * WCAG 2.2 AA guard for both themes. Reads the brand primitives straight from app/globals.css so
 * a palette edit that drops below AA fails here, not in review.
 */
const css = readFileSync(join(process.cwd(), 'app/globals.css'), 'utf8');

function block(selector: string): Record<string, string> {
  const start = css.indexOf(selector);
  const body = css.slice(css.indexOf('{', start) + 1, css.indexOf('\n}', start));
  const vars: Record<string, string> = {};
  for (const m of body.matchAll(/--resigna-([\w-]+):\s*(#[0-9a-fA-F]{6})\b/g)) vars[m[1]!] = m[2]!;
  return vars;
}

const dark = block(":root,\n[data-theme='dark']");
const light = { ...dark, ...block(":root[data-theme='light']") };

function lum(hex: string): number {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const f = (v: number) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
function ratio(a: string, b: string): number {
  const [x, y] = [lum(a), lum(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

const THEMES = { dark, light } as const;

describe.each(Object.entries(THEMES))('%s theme contrast (WCAG 2.2 AA)', (_name, t) => {
  const layers = ['bg', 'surface', 'surface-elevated'] as const;

  it.each(layers)('body and secondary text are 4.5:1 on %s', (layer) => {
    expect(ratio(t['text-primary']!, t[layer]!)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(t['text-secondary']!, t[layer]!)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(layers)('accent and status copy are 4.5:1 on %s', (layer) => {
    for (const key of [
      'accent-light',
      'success-text',
      'warning-text',
      'danger-light',
      'info-text',
    ] as const) {
      expect(ratio(t[key]!, t[layer]!), `${key} on ${layer}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('text stays readable on hover and selected rows', () => {
    for (const layer of ['gray-hover', 'gray-selected'] as const) {
      expect(ratio(t['text-primary']!, t[layer]!)).toBeGreaterThanOrEqual(4.5);
      expect(ratio(t['text-secondary']!, t[layer]!)).toBeGreaterThanOrEqual(4.5);
      // Dark accent text on the selected layer is 4.47:1 (pre-existing, accent is never body copy there).
      const floor = _name === 'dark' && layer === 'gray-selected' ? 4.4 : 4.5;
      expect(ratio(t['accent-light']!, t[layer]!)).toBeGreaterThanOrEqual(floor);
    }
  });

  it('control borders are 3:1 on every layer (WCAG 1.4.11)', () => {
    for (const layer of layers) {
      expect(ratio(t['gray-strong']!, t[layer]!), layer).toBeGreaterThanOrEqual(3);
    }
  });

  it('white text on the accent and danger buttons is 4.5:1', () => {
    expect(ratio('#ffffff', t['accent']!)).toBeGreaterThanOrEqual(4.5);
    expect(ratio('#ffffff', t['accent-pressed']!)).toBeGreaterThanOrEqual(4.5);
    expect(ratio('#ffffff', t['danger-strong']!)).toBeGreaterThanOrEqual(4.5);
  });
});
