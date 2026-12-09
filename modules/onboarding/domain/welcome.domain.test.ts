import { describe, expect, it } from 'vitest';
import { welcomeSlides } from './welcome.domain';

describe('welcomeSlides', () => {
  it('has three slides and greets by first name', () => {
    const slides = welcomeSlides('Semi');
    expect(slides.map((s) => s.id)).toEqual(['idea', 'how', 'first']);
    expect(slides[0]!.title).toBe('Welcome to Resigna, Semi');
  });

  it('falls back to a plain title without a name', () => {
    expect(welcomeSlides(undefined)[0]!.title).toBe('Welcome to Resigna');
  });
});
