import { describe, expect, it } from 'vitest';
import { surfaceForHost } from './consent';

describe('surfaceForHost', () => {
  it('treats the landing host as the website and every other host as the app', () => {
    const landing = 'https://resigna.space';
    expect(surfaceForHost('resigna.space', landing)).toBe('website');
    expect(surfaceForHost('app.resigna.space', landing)).toBe('app');
  });
  it('is the app when there is no landing split', () => {
    expect(surfaceForHost('localhost:3000', undefined)).toBe('app');
  });
});
