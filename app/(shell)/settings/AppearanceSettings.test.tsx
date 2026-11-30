import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { latestRelease } from '@/config/whats-new';
import { useAppearanceStore } from '@/stores/appearance.store';
import { useSidebarStore } from '@/stores/sidebar.store';
import { useWhatsNewStore } from '@/stores/whats-new.store';
import { AppearanceSettings } from './AppearanceSettings';

describe('AppearanceSettings', () => {
  beforeEach(() => {
    useAppearanceStore.setState({ layout: 'full' });
    useSidebarStore.setState({ isCollapsed: false });
    useWhatsNewStore.setState({ seenId: null });
  });

  it('starts on Default and switches to Compact', async () => {
    render(<AppearanceSettings />);
    expect(screen.getByRole('radio', { name: /Default/ })).toBeChecked();

    await userEvent.click(screen.getByRole('radio', { name: /Compact/ }));
    expect(screen.getByRole('radio', { name: /Compact/ })).toBeChecked();
    expect(useAppearanceStore.getState().layout).toBe('compact');
    expect(screen.getByRole('link', { name: /Explore how we built Resigna/ })).toHaveAttribute(
      'href',
      '/design-system',
    );
  });

  it('collapses the sidebar and hides what’s new', async () => {
    render(<AppearanceSettings />);
    await userEvent.click(screen.getByRole('switch', { name: 'Collapse the sidebar' }));
    expect(useSidebarStore.getState().isCollapsed).toBe(true);

    await userEvent.click(screen.getByRole('switch', { name: "Show what's new in the sidebar" }));
    expect(useWhatsNewStore.getState().seenId).toBe(latestRelease!.id);
  });
});
