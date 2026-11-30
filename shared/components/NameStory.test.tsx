import { describe, expect, it } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { vi } from 'vitest';
import { NameStory } from './NameStory';

describe('NameStory', () => {
  it('announces loading in text and hides the animated words from screen readers', () => {
    const { container } = render(<NameStory />);
    expect(screen.getByRole('status')).toHaveTextContent('Loading Resigna');
    expect(container.querySelector('[aria-hidden="true"]')).toHaveTextContent(
      /RESEARCH.*SIGNAL.*DESIGN/,
    );
  });

  it('resolves into the Resigna lockup with the signal mark', () => {
    vi.useFakeTimers();
    const { container } = render(<NameStory />);
    expect(container.querySelector('[data-resolved="true"]')).toBeNull();
    act(() => {
      vi.advanceTimersByTime(2400);
    });
    const lockup = container.querySelector('[data-resolved="true"]')!;
    expect(lockup).toHaveTextContent('Resigna');
    expect(lockup.querySelector('svg')).not.toBeNull();
    vi.useRealTimers();
  });
});
