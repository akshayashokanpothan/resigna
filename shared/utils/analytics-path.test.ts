import { describe, expect, it } from 'vitest';
import { isTrackedPath, normalizeAnalyticsPath } from './analytics-path';

const ID = '3f2b8c1e-5a4d-4e6f-9b7a-1c2d3e4f5a6b';

describe('normalizeAnalyticsPath', () => {
  it('replaces ids with a placeholder', () => {
    expect(normalizeAnalyticsPath(`/projects/${ID}/sources/${ID}`)).toBe(
      '/projects/[id]/sources/[id]',
    );
  });
  it('keeps only a plain tab value', () => {
    expect(normalizeAnalyticsPath(`/projects/${ID}`, 'themes')).toBe('/projects/[id]?tab=themes');
    expect(normalizeAnalyticsPath('/projects', 'a b<script>')).toBe('/projects');
  });
  it('hides share tokens and trailing slashes', () => {
    expect(normalizeAnalyticsPath('/s/abcDEF123/')).toBe('/s/[token]');
    expect(normalizeAnalyticsPath('/')).toBe('/');
  });
});

describe('isTrackedPath', () => {
  it('skips admin, share links and invites', () => {
    expect(isTrackedPath('/admin')).toBe(false);
    expect(isTrackedPath('/admin/users/x')).toBe(false);
    expect(isTrackedPath('/f/abc')).toBe(false);
    expect(isTrackedPath('/invite/abc')).toBe(false);
  });
  it('tracks product and marketing pages', () => {
    expect(isTrackedPath('/projects')).toBe(true);
    expect(isTrackedPath('/pricing')).toBe(true);
    expect(isTrackedPath('/')).toBe(true);
  });
});
