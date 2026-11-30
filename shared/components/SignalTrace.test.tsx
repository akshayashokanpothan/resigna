import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { SignalTrace } from './SignalTrace';
import { Button } from './Button';
import { LOGO_EDGES, LOGO_NODES } from './Logo';

describe('SignalTrace', () => {
  it('draws the mark from the logo geometry plus one travelling trace', () => {
    const { container } = render(<SignalTrace decorative />);
    const svg = container.querySelector('svg')!;
    expect(svg.querySelectorAll('circle')).toHaveLength(LOGO_NODES.length);
    expect(svg.querySelectorAll('line')).toHaveLength(LOGO_EDGES.length);
    expect(svg.querySelectorAll('path')).toHaveLength(1);
    expect(svg).toHaveAttribute('aria-hidden', 'true');
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('announces loading with a visible or screen-reader label', () => {
    const { rerender } = render(<SignalTrace label="Reloading…" />);
    expect(screen.getByRole('status')).toHaveTextContent('Reloading…');
    rerender(<SignalTrace />);
    expect(screen.getByRole('status')).toHaveTextContent('Loading');
  });

  it('replaces the leading icon in a pending Button', () => {
    const { container } = render(
      <Button isLoading loadingText="Saving…">
        Save
      </Button>,
    );
    expect(screen.getByRole('button')).toHaveAttribute('aria-busy', 'true');
    expect(container.querySelector('[data-loader="signal-trace"]')).not.toBeNull();
  });
});
