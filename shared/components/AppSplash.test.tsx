import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';

afterEach(() => {
  vi.useRealTimers();
  delete document.documentElement.dataset.splash;
  sessionStorage.clear();
  vi.resetModules();
});

async function load() {
  // Fresh module per test: the "already shown in this document" flag lives at module level.
  return (await import('./AppSplash')).AppSplash;
}

describe('AppSplash', () => {
  it('covers the page on a full load, then fades away and remembers the session', async () => {
    vi.useFakeTimers();
    document.documentElement.dataset.splash = 'short';
    const AppSplash = await load();
    render(<AppSplash />);
    expect(screen.getByTestId('app-splash')).toBeInTheDocument();
    expect(sessionStorage.getItem('resigna-splash-seen')).toBe('1');
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    act(() => {
      vi.advanceTimersByTime(320);
    });
    expect(screen.queryByTestId('app-splash')).toBeNull();
  });

  it('does not show again on in-app navigation in the same document', async () => {
    vi.useFakeTimers();
    document.documentElement.dataset.splash = 'short';
    const AppSplash = await load();
    const first = render(<AppSplash />);
    first.unmount();
    render(<AppSplash />);
    expect(screen.queryByTestId('app-splash')).toBeNull();
  });

  it('skips on click', async () => {
    vi.useFakeTimers();
    document.documentElement.dataset.splash = 'full';
    const AppSplash = await load();
    render(<AppSplash />);
    act(() => {
      screen.getByTestId('app-splash').click();
    });
    act(() => {
      vi.advanceTimersByTime(320);
    });
    expect(screen.queryByTestId('app-splash')).toBeNull();
  });
});
