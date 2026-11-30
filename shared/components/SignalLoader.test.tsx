import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { SignalLoader } from './SignalLoader';
import { LOGO_EDGES, LOGO_NODES } from './Logo';

describe('SignalLoader', () => {
  it('announces loading with the visible label, never through the animation alone', () => {
    render(<SignalLoader label="Finding the signal…" />);
    expect(screen.getByRole('status')).toHaveTextContent('Finding the signal…');
  });

  it('falls back to a screen-reader label when there is no visible one', () => {
    render(<SignalLoader srLabel="Loading Resigna" />);
    expect(screen.getByRole('status')).toHaveTextContent('Loading Resigna');
  });

  it('is hidden from assistive technology when decorative', () => {
    const { container } = render(<SignalLoader decorative />);
    expect(screen.queryByRole('status')).toBeNull();
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  });

  it('resolves into the approved mark: same nodes and edges as the logo', () => {
    const { container } = render(<SignalLoader decorative animated={false} />);
    const svg = container.querySelector('svg')!;
    const nodes = Array.from(svg.querySelectorAll('circle[r="7.8"]')).filter(
      (c) => !c.getAttribute('class')?.includes('halo'),
    );
    expect(nodes.map((c) => [Number(c.getAttribute('cx')), Number(c.getAttribute('cy'))])).toEqual(
      LOGO_NODES.map(([x, y]) => [x, y]),
    );
    expect(svg.querySelectorAll('line[pathLength="1"]')).toHaveLength(LOGO_EDGES.length);
    expect(svg).toHaveAttribute('data-animated', 'false');
  });

  it('uses the short version at the inline size and the story elsewhere', () => {
    const { container, rerender } = render(<SignalLoader decorative size="inline" />);
    expect(container.querySelector('svg')).toHaveAttribute('data-variant', 'short');
    rerender(<SignalLoader decorative size="large" />);
    expect(container.querySelector('svg')).toHaveAttribute('data-variant', 'story');
  });
});
